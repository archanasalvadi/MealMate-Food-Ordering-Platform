<?php
require_once __DIR__ . '/config/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['status' => 'error', 'message' => 'Method not allowed'], 405);
}

$restaurant = requireRestaurantAuth();
$resName = $restaurant['restaurant_name'];
$resEmail = $restaurant['email'];

$itemId = filter_var($_POST['id'] ?? null, FILTER_VALIDATE_INT);
$food_name = trim($_POST['food_name'] ?? '');
$category = strtolower(trim($_POST['category'] ?? ''));

if ($category === 'burgers') {
    $category = 'burger';
}

$conn = getDbConnection();

if ($itemId && $itemId > 0) {
    $stmt = $conn->prepare(
        'DELETE FROM food_items WHERE id = ? AND (LOWER(restaurant_name) = LOWER(?) OR LOWER(restaurant_name) = LOWER(?))'
    );
    $stmt->bind_param('iss', $itemId, $resName, $resEmail);
} else {
    if ($food_name === '') {
        $conn->close();
        jsonResponse(['status' => 'error', 'message' => 'Please provide a food name or item ID to delete.'], 400);
    }

    if ($category !== '') {
        $stmt = $conn->prepare(
            'DELETE FROM food_items
             WHERE (LOWER(restaurant_name) = LOWER(?) OR LOWER(restaurant_name) = LOWER(?))
               AND LOWER(food_name) = LOWER(?)
               AND LOWER(category) = LOWER(?)'
        );
        $stmt->bind_param('ssss', $resName, $resEmail, $food_name, $category);
    } else {
        $stmt = $conn->prepare(
            'DELETE FROM food_items
             WHERE (LOWER(restaurant_name) = LOWER(?) OR LOWER(restaurant_name) = LOWER(?))
               AND LOWER(food_name) = LOWER(?)'
        );
        $stmt->bind_param('sss', $resName, $resEmail, $food_name);
    }
}

if (!$stmt) {
    $conn->close();
    jsonResponse(['status' => 'error', 'message' => 'Failed to prepare delete query.'], 500);
}

if ($stmt->execute()) {
    $affected = $stmt->affected_rows;
    $stmt->close();
    $conn->close();

    if ($affected > 0) {
        $label = $food_name !== '' ? $food_name : 'Food item';
        jsonResponse([
            'status' => 'success',
            'message' => "$label deleted successfully.",
            'deleted' => $affected
        ]);
    }

    jsonResponse(['status' => 'error', 'message' => 'No matching item found under your restaurant.'], 404);
}

$err = $stmt->error;
$stmt->close();
$conn->close();
error_log('Delete food item failed: ' . $err);
jsonResponse(['status' => 'error', 'message' => 'Failed to delete food item.'], 500);
