<?php
require_once __DIR__ . '/config/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['status' => 'error', 'message' => 'Method not allowed'], 405);
}

$restaurant = requireRestaurantAuth();
$restaurant_name = $restaurant['restaurant_name'];

$food_name = trim($_POST['food_name'] ?? '');
$category = strtolower(trim($_POST['category'] ?? ''));
$price = filter_var($_POST['price'] ?? null, FILTER_VALIDATE_FLOAT);
$description = trim($_POST['description'] ?? '');

$allowedCategories = ['pizza', 'burger', 'burgers', 'noodles', 'biryani', 'chinese', 'desserts', 'healthy', 'drinks'];

if ($food_name === '' || $category === '' || $price === false || $price <= 0) {
    jsonResponse(['status' => 'error', 'message' => 'Please provide a valid food name, category, and positive price.'], 400);
}

if (!in_array($category, $allowedCategories, true)) {
    jsonResponse(['status' => 'error', 'message' => 'Invalid category selected.'], 400);
}

if ($category === 'burgers') {
    $category = 'burger';
}

$conn = getDbConnection();

$stmt = $conn->prepare('INSERT INTO food_items (restaurant_name, food_name, category, price, description) VALUES (?, ?, ?, ?, ?)');
if (!$stmt) {
    $conn->close();
    jsonResponse(['status' => 'error', 'message' => 'Failed to prepare query.'], 500);
}

$stmt->bind_param('sssds', $restaurant_name, $food_name, $category, $price, $description);

if ($stmt->execute()) {
    $insertedId = $stmt->insert_id;
    $stmt->close();
    $conn->close();
    jsonResponse([
        'status' => 'success',
        'message' => "$food_name added successfully!",
        'data' => [
            'id' => $insertedId,
            'restaurant_name' => $restaurant_name,
            'food_name' => $food_name,
            'category' => $category,
            'price' => number_format((float)$price, 2, '.', ''),
            'description' => $description
        ]
    ], 201);
}

$err = $stmt->error;
$stmt->close();
$conn->close();
error_log('Add food item failed: ' . $err);
jsonResponse(['status' => 'error', 'message' => 'Failed to add food item.'], 500);
