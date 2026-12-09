<?php
require_once __DIR__ . '/config/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['status' => 'error', 'message' => 'Method not allowed'], 405);
}

$authCustomer = requireCustomerAuth();
$user_id = $authCustomer['id'];

$conn = getDbConnection();

$user_stmt = $conn->prepare('SELECT email, name, phone, address FROM customers WHERE id = ? LIMIT 1');
$user_stmt->bind_param('i', $user_id);
$user_stmt->execute();
$user_result = $user_stmt->get_result();
$user = $user_result->fetch_assoc();
$user_stmt->close();

if (!$user) {
    $conn->close();
    jsonResponse(['status' => 'error', 'message' => 'Customer account not found.'], 404);
}

$payment_method = trim($_POST['payment_method'] ?? 'Cash on Delivery');
$allowedPayments = ['Cash on Delivery', 'Online Payment (UPI / Card)'];
if (!in_array($payment_method, $allowedPayments, true)) {
    $payment_method = 'Cash on Delivery';
}

$rawItems = $_POST['items'] ?? '';
$requestedItems = json_decode($rawItems, true);

if (!is_array($requestedItems) || count($requestedItems) === 0) {
    $conn->close();
    jsonResponse(['status' => 'error', 'message' => 'Your order has no valid items.'], 400);
}

// Validate every item against authoritative database prices and group by restaurant
$lookupStmt = $conn->prepare('SELECT id, restaurant_name, food_name, price FROM food_items WHERE id = ? LIMIT 1');
if (!$lookupStmt) {
    $conn->close();
    jsonResponse(['status' => 'error', 'message' => 'Failed to prepare item lookup.'], 500);
}

$groupedByRestaurant = [];

foreach ($requestedItems as $entry) {
    $itemId = filter_var($entry['id'] ?? null, FILTER_VALIDATE_INT);
    $qty = filter_var($entry['qty'] ?? null, FILTER_VALIDATE_INT);

    if (!$itemId || $itemId <= 0 || !$qty || $qty <= 0 || $qty > 50) {
        $lookupStmt->close();
        $conn->close();
        jsonResponse(['status' => 'error', 'message' => 'Invalid item or quantity in order.'], 400);
    }

    $lookupStmt->bind_param('i', $itemId);
    $lookupStmt->execute();
    $res = $lookupStmt->get_result();
    $dbItem = $res->fetch_assoc();

    if (!$dbItem) {
        $lookupStmt->close();
        $conn->close();
        jsonResponse(['status' => 'error', 'message' => "Selected dish (ID #$itemId) is no longer available."], 404);
    }

    $restName = $dbItem['restaurant_name'];
    if (!isset($groupedByRestaurant[$restName])) {
        $groupedByRestaurant[$restName] = [
            'labels' => [],
            'subtotal' => 0.0
        ];
    }

    $groupedByRestaurant[$restName]['labels'][] = $dbItem['food_name'] . ' × ' . $qty;
    $groupedByRestaurant[$restName]['subtotal'] += ((float)$dbItem['price']) * $qty;
}

$lookupStmt->close();

$deliveryFeePerOrder = 30.00;
$order_date = date('Y-m-d H:i:s');
$status = 'Pending';
$createdOrderIds = [];

$conn->begin_transaction();

$insertStmt = $conn->prepare(
    'INSERT INTO orders (customer_email, restaurant, item, price, payment_method, status, order_date)
     VALUES (?, ?, ?, ?, ?, ?, ?)'
);

if (!$insertStmt) {
    $conn->rollback();
    $conn->close();
    jsonResponse(['status' => 'error', 'message' => 'Failed to prepare order insert.'], 500);
}

foreach ($groupedByRestaurant as $restName => $group) {
    $itemSummary = implode(', ', $group['labels']);
    $orderTotal = round($group['subtotal'] + $deliveryFeePerOrder, 2);

    $insertStmt->bind_param(
        'sssdsss',
        $user['email'],
        $restName,
        $itemSummary,
        $orderTotal,
        $payment_method,
        $status,
        $order_date
    );

    if (!$insertStmt->execute()) {
        $err = $insertStmt->error;
        $insertStmt->close();
        $conn->rollback();
        $conn->close();
        error_log('Order insert failed: ' . $err);
        jsonResponse(['status' => 'error', 'message' => 'Failed to place order.'], 500);
    }

    $createdOrderIds[] = $insertStmt->insert_id;
}

$insertStmt->close();
$conn->commit();
$conn->close();

jsonResponse([
    'status' => 'success',
    'message' => 'Order placed successfully!',
    'order_ids' => $createdOrderIds,
    'order_id' => $createdOrderIds[0] ?? null,
    'order_status' => $status,
    'user' => [
        'name' => $user['name'],
        'phone' => $user['phone'],
        'address' => $user['address'],
        'email' => $user['email']
    ]
], 201);
