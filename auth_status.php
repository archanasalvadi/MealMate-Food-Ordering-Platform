<?php
require_once __DIR__ . '/config/db.php';

if (!empty($_SESSION['user_id'])) {
    jsonResponse([
        'status' => 'authenticated',
        'role' => 'customer',
        'user' => [
            'id' => (int)$_SESSION['user_id'],
            'name' => $_SESSION['name'] ?? '',
            'email' => $_SESSION['customer_email'] ?? ''
        ]
    ]);
}

if (!empty($_SESSION['restaurant_id'])) {
    jsonResponse([
        'status' => 'authenticated',
        'role' => 'restaurant',
        'restaurant' => [
            'id' => (int)$_SESSION['restaurant_id'],
            'restaurant_name' => $_SESSION['restaurant_name'] ?? '',
            'email' => $_SESSION['restaurant_email'] ?? ''
        ]
    ]);
}

jsonResponse([
    'status' => 'guest',
    'role' => 'guest'
]);
