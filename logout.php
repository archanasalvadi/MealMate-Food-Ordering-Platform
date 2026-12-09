<?php
require_once __DIR__ . '/config/db.php';

$_SESSION = [];
if (ini_get('session.use_cookies')) {
    $params = session_get_cookie_params();
    setcookie(
        session_name(),
        '',
        time() - 42000,
        $params['path'],
        $params['domain'],
        $params['secure'],
        $params['httponly']
    );
}
session_destroy();

$acceptsJson = str_contains($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json') || $_SERVER['REQUEST_METHOD'] === 'POST';
if ($acceptsJson) {
    jsonResponse(['status' => 'success', 'message' => 'Logged out successfully.']);
}

header('Location: index.html');
exit();
