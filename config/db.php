<?php
/**
 * Shared database connection, environment loader, JSON response, and auth helpers.
 */

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

/**
 * Load key=value pairs from project .env file if present.
 */
function loadEnvFile(string $path): void
{
    if (!is_file($path) || !is_readable($path)) {
        return;
    }

    $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return;
    }

    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#')) {
            continue;
        }
        $parts = explode('=', $trimmed, 2);
        if (count($parts) !== 2) {
            continue;
        }
        $key = trim($parts[0]);
        $value = trim($parts[1]);
        $value = trim($value, "\"'");

        if ($key !== '' && getenv($key) === false) {
            putenv("$key=$value");
            $_ENV[$key] = $value;
        }
    }
}

loadEnvFile(dirname(__DIR__) . '/.env');

/**
 * Send a JSON response and terminate execution.
 */
function jsonResponse(array $payload, int $statusCode = 200): void
{
    if (!headers_sent()) {
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit();
}

/**
 * Establish and return a MySQLi connection using environment variables.
 */
function getDbConnection(): mysqli
{
    $host = getenv('DB_HOST') ?: '127.0.0.1';
    $port = (int)(getenv('DB_PORT') ?: 3306);
    $user = getenv('DB_USER') ?: 'root';
    $pass = getenv('DB_PASS') !== false ? getenv('DB_PASS') : '';
    $name = getenv('DB_NAME') ?: 'Miniproject';

    mysqli_report(MYSQLI_REPORT_OFF);
    $conn = @new mysqli($host, $user, $pass, $name, $port);

    if ($conn->connect_error) {
        error_log('MEALMATE DB connection error: ' . $conn->connect_error);
        jsonResponse([
            'status' => 'error',
            'message' => 'Database connection failed. Please verify your .env configuration and MySQL service.'
        ], 500);
    }

    $conn->set_charset('utf8mb4');
    return $conn;
}

/**
 * Require an authenticated customer session.
 */
function requireCustomerAuth(): array
{
    if (empty($_SESSION['user_id'])) {
        jsonResponse([
            'status' => 'error',
            'message' => 'Please sign in as a customer to continue.'
        ], 401);
    }

    return [
        'id' => (int)$_SESSION['user_id'],
        'name' => $_SESSION['name'] ?? '',
        'email' => $_SESSION['customer_email'] ?? ''
    ];
}

/**
 * Require an authenticated restaurant session.
 */
function requireRestaurantAuth(): array
{
    if (empty($_SESSION['restaurant_id']) || empty($_SESSION['restaurant_name'])) {
        jsonResponse([
            'status' => 'error',
            'message' => 'Please sign in through the Restaurant Portal to manage items or orders.'
        ], 401);
    }

    return [
        'id' => (int)$_SESSION['restaurant_id'],
        'restaurant_name' => $_SESSION['restaurant_name'],
        'email' => $_SESSION['restaurant_email'] ?? ''
    ];
}
