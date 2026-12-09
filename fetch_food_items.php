<?php
require_once __DIR__ . '/config/db.php';

$category = strtolower(trim($_GET['category'] ?? ''));
if ($category === 'burgers') {
    $category = 'burger';
}
if ($category === 'all') {
    $category = '';
}
$query = trim($_GET['q'] ?? '');

$conn = getDbConnection();

$sql = 'SELECT id, restaurant_name, food_name, category, price, description, created_at FROM food_items WHERE 1=1';
$types = '';
$params = [];

if ($category !== '') {
    $sql .= ' AND LOWER(category) = LOWER(?)';
    $types .= 's';
    $params[] = $category;
}

if ($query !== '') {
    $like = '%' . $query . '%';
    $sql .= ' AND (LOWER(food_name) LIKE LOWER(?) OR LOWER(restaurant_name) LIKE LOWER(?) OR LOWER(category) LIKE LOWER(?) OR LOWER(description) LIKE LOWER(?))';
    $types .= 'ssss';
    $params[] = $like;
    $params[] = $like;
    $params[] = $like;
    $params[] = $like;
}

$sql .= ' ORDER BY id DESC';

$stmt = $conn->prepare($sql);
if (!$stmt) {
    $conn->close();
    jsonResponse(['status' => 'error', 'message' => 'Failed to fetch food items.'], 500);
}

if ($types !== '') {
    $stmt->bind_param($types, ...$params);
}

$stmt->execute();
$result = $stmt->get_result();
$items = $result->fetch_all(MYSQLI_ASSOC);

$stmt->close();
$conn->close();

jsonResponse($items);
