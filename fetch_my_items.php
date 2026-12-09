<?php
require_once __DIR__ . '/config/db.php';

$restaurant = requireRestaurantAuth();
$resName = $restaurant['restaurant_name'];
$resEmail = $restaurant['email'];

$conn = getDbConnection();

$stmt = $conn->prepare(
    'SELECT id, food_name, category, price, description, restaurant_name, created_at
     FROM food_items
     WHERE LOWER(restaurant_name) = LOWER(?) OR LOWER(restaurant_name) = LOWER(?)
     ORDER BY created_at DESC, id DESC'
);

if (!$stmt) {
    $conn->close();
    jsonResponse(['status' => 'error', 'message' => 'Failed to fetch restaurant items.'], 500);
}

$stmt->bind_param('ss', $resName, $resEmail);
$stmt->execute();
$result = $stmt->get_result();
$rows = $result->fetch_all(MYSQLI_ASSOC);

$stmt->close();
$conn->close();

jsonResponse($rows);
