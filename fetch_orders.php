<?php
require_once __DIR__ . '/config/db.php';

$conn = getDbConnection();

if (!empty($_SESSION['user_id'])) {
    $email = $_SESSION['customer_email'] ?? '';
    if ($email === '') {
        $conn->close();
        jsonResponse([]);
    }

    $stmt = $conn->prepare(
        'SELECT id, customer_email, restaurant, item, price, payment_method, status, order_date
         FROM orders
         WHERE LOWER(customer_email) = LOWER(?)
         ORDER BY order_date DESC, id DESC'
    );
    $stmt->bind_param('s', $email);
} elseif (!empty($_SESSION['restaurant_id'])) {
    $resName = $_SESSION['restaurant_name'] ?? '';
    $resEmail = $_SESSION['restaurant_email'] ?? '';

    $stmt = $conn->prepare(
        'SELECT id, customer_email, restaurant, item, price, payment_method, status, order_date
         FROM orders
         WHERE LOWER(restaurant) = LOWER(?) OR LOWER(restaurant) = LOWER(?)
         ORDER BY order_date DESC, id DESC'
    );
    $stmt->bind_param('ss', $resName, $resEmail);
} else {
    $conn->close();
    jsonResponse(['status' => 'error', 'message' => 'Authentication required to view orders.'], 401);
}

if (!$stmt) {
    $conn->close();
    jsonResponse(['status' => 'error', 'message' => 'Failed to fetch orders.'], 500);
}

$stmt->execute();
$result = $stmt->get_result();
$rows = $result->fetch_all(MYSQLI_ASSOC);

$stmt->close();
$conn->close();

jsonResponse($rows);
