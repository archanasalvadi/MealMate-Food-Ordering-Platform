<?php
require_once __DIR__ . '/config/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['status' => 'error', 'message' => 'Method not allowed'], 405);
}

$restaurant = requireRestaurantAuth();
$resName = $restaurant['restaurant_name'];
$resEmail = $restaurant['email'];

$orderId = filter_var($_POST['order_id'] ?? null, FILTER_VALIDATE_INT);
$newStatus = trim($_POST['status'] ?? '');

$allowedStatuses = ['Pending', 'Preparing', 'Out for Delivery', 'Delivered'];

if (!$orderId || $orderId <= 0 || !in_array($newStatus, $allowedStatuses, true)) {
    jsonResponse(['status' => 'error', 'message' => 'Invalid order ID or status.'], 400);
}

$conn = getDbConnection();

$stmt = $conn->prepare(
    'UPDATE orders
     SET status = ?
     WHERE id = ? AND (LOWER(restaurant) = LOWER(?) OR LOWER(restaurant) = LOWER(?))'
);

if (!$stmt) {
    $conn->close();
    jsonResponse(['status' => 'error', 'message' => 'Failed to prepare status update.'], 500);
}

$stmt->bind_param('siss', $newStatus, $orderId, $resName, $resEmail);
$stmt->execute();
$affected = $stmt->affected_rows;
$stmt->close();
$conn->close();

if ($affected > 0) {
    jsonResponse([
        'status' => 'success',
        'message' => "Order #$orderId updated to $newStatus.",
        'order_id' => $orderId,
        'new_status' => $newStatus
    ]);
}

jsonResponse(['status' => 'error', 'message' => 'Order not found or status unchanged.'], 404);
