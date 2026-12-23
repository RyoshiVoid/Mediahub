<?php
// Small, dependency-free helpers for the Mediahub tests.
// Every test copies the application into its own temporary folder; storage/ and database/ of the
// real installation are never touched. Tests talk to the copy through PHP's built-in web server,
// because sign-in, sessions, CSRF and routing are part of what they check.

$GLOBALS['T'] = ['pass' => 0, 'fail' => 0, 'sandboxes' => [], 'servers' => []];

function t_copy($src, $dst) {
    if (is_link($src)) return;   // the tests do not need symlinked source files
    if (is_dir($src)) {
        if (!@mkdir($dst, 0777, true) && !is_dir($dst)) throw new RuntimeException("Cannot create $dst");
        foreach (scandir($src) as $n) if ($n !== '.' && $n !== '..') t_copy($src.DIRECTORY_SEPARATOR.$n, $dst.DIRECTORY_SEPARATOR.$n);
        return;
    }
    if (is_file($src) && !@copy($src, $dst)) throw new RuntimeException("Cannot copy $src");
}

function t_sandbox() {
    $src = dirname(__DIR__);
    $dst = rtrim(sys_get_temp_dir(), '/\\').DIRECTORY_SEPARATOR.'mediahub-tests-'.getmypid().'-'.bin2hex(random_bytes(4));
    if (!@mkdir($dst, 0777, true)) throw new RuntimeException("Cannot create sandbox $dst");
    foreach (scandir($src) as $n) {
        if ($n === '.' || $n === '..' || in_array($n, ['.git', 'storage', 'database', 'bin', 'tests'], true)) continue;
        t_copy($src.DIRECTORY_SEPARATOR.$n, $dst.DIRECTORY_SEPARATOR.$n);
    }
    foreach (['storage', 'storage/videos', 'storage/manga', 'storage/thumbs', 'storage/web', 'storage/backups', 'database'] as $d) @mkdir($dst.DIRECTORY_SEPARATOR.$d, 0777, true);
    $GLOBALS['T']['sandboxes'][] = $dst;
    return $dst;
}

function t_rmdir($path) {
    if (is_link($path) || is_file($path)) { @unlink($path); return; }
    if (!is_dir($path)) return;
    foreach (scandir($path) as $n) if ($n !== '.' && $n !== '..') t_rmdir($path.DIRECTORY_SEPARATOR.$n);
    @rmdir($path);
}

function t_cli($sandbox, $code, $args = []) {
    $file = $sandbox.DIRECTORY_SEPARATOR.'.test-'.bin2hex(random_bytes(4)).'.php';
    if (file_put_contents($file, "<?php\n".$code) === false) throw new RuntimeException("Cannot write helper script in $sandbox");
    $cmd = array_merge([PHP_BINARY, $file], $args);
    $proc = proc_open($cmd, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, $sandbox, null, ['bypass_shell' => true]);
    if (!is_resource($proc)) { @unlink($file); throw new RuntimeException('Cannot start PHP CLI'); }
    fclose($pipes[0]);
    $out = stream_get_contents($pipes[1]);
    $err = stream_get_contents($pipes[2]);
    fclose($pipes[1]); fclose($pipes[2]);
    $rc = proc_close($proc);
    @unlink($file);
    return [$rc, $out, $err];
}

function t_cli_ok($sandbox, $code, $label = 'PHP helper', $args = []) {
    [$rc, $out, $err] = t_cli($sandbox, $code, $args);
    if ($rc !== 0 || trim($err) !== '') {
        t_assert(false, $label.' exited '.$rc.($err !== '' ? ': '.trim($err) : '').($out !== '' ? ' / '.trim($out) : ''));
    } else {
        t_assert(true, $label);
    }
    return $out;
}

function t_php_json($sandbox, $code, $label = 'PHP helper JSON') {
    $out = t_cli_ok($sandbox, $code, $label);
    $j = json_decode(trim($out), true);
    if (!is_array($j)) {
        t_assert(false, $label.' did not return JSON: '.substr($out, 0, 300));
        return null;
    }
    return $j;
}

function t_find_port() {
    $s = @stream_socket_server('tcp://127.0.0.1:0', $errno, $errstr);
    if (!$s) throw new RuntimeException("Cannot find a free port: $errstr");
    $name = stream_socket_get_name($s, false);
    fclose($s);
    $port = (int)substr($name, strrpos($name, ':') + 1);
    if ($port <= 0) throw new RuntimeException('Could not read the free port');
    return $port;
}

function t_server($sandbox) {
    $port = t_find_port();
    $log = $sandbox.DIRECTORY_SEPARATOR.'server.log';
    $cmd = [PHP_BINARY, '-d', 'display_errors=0', '-S', '127.0.0.1:'.$port, '-t', $sandbox, $sandbox.DIRECTORY_SEPARATOR.'router.php'];
    $proc = proc_open($cmd, [0 => ['pipe', 'r'], 1 => ['file', $log, 'a'], 2 => ['file', $log, 'a']], $pipes, $sandbox, null, ['bypass_shell' => true]);
    if (!is_resource($proc)) throw new RuntimeException('Cannot start the built-in web server');
    if (isset($pipes[0])) fclose($pipes[0]);
    $ready = false;
    for ($i = 0; $i < 120; $i++) {
        $fp = @fsockopen('127.0.0.1', $port, $errno, $errstr, 0.2);
        if ($fp) { fclose($fp); $ready = true; break; }
        $st = proc_get_status($proc);
        if (!$st['running']) break;
        usleep(50000);
    }
    if (!$ready) {
        proc_terminate($proc, 15); proc_close($proc);
        $logText = @file_get_contents($log);
        throw new RuntimeException('The built-in web server did not start on port '.$port.($logText ? ":\n".$logText : ''));
    }
    $srv = ['proc' => $proc, 'port' => $port, 'log' => $log, 'sandbox' => $sandbox];
    $GLOBALS['T']['servers'][] = $srv;
    return $srv;
}

function t_stop_server($proc) {
    if (!is_resource($proc)) return;
    proc_terminate($proc, 15);
    for ($i = 0; $i < 40; $i++) {
        $st = proc_get_status($proc);
        if (!$st['running']) break;
        usleep(50000);
    }
    $st = proc_get_status($proc);
    if ($st['running']) proc_terminate($proc, 9);
    proc_close($proc);
}

function t_cleanup() {
    $T = &$GLOBALS['T'];
    foreach ($T['servers'] as $srv) t_stop_server($srv['proc']);
    $T['servers'] = [];
    if (getenv('MEDIAHUB_TEST_KEEP') === '1') {
        if (!empty($T['sandboxes']) && empty($T['kept_printed'])) {
            $T['kept_printed'] = true;
            fwrite(STDERR, "Kept test folders:\n  ".implode("\n  ", $T['sandboxes'])."\n");
        }
        return;
    }
    foreach ($T['sandboxes'] as $dir) t_rmdir($dir);
    $T['sandboxes'] = [];
}

register_shutdown_function('t_cleanup');

function t_assert($ok, $msg) {
    if ($ok) { $GLOBALS['T']['pass']++; return; }
    $GLOBALS['T']['fail']++;
    echo "FAIL: $msg\n";
}

function t_same($actual, $expected, $msg) {
    t_assert($actual === $expected, $msg.' (got '.var_export($actual, true).', expected '.var_export($expected, true).')');
}

function t_contains($haystack, $needle, $msg) {
    t_assert(is_string($haystack) && strpos($haystack, $needle) !== false, $msg.' (missing '.var_export($needle, true).')');
}

function t_done($title) {
    t_cleanup();
    $T = $GLOBALS['T'];
    echo $title.': '.$T['pass'].' passed, '.$T['fail'].' failed'.PHP_EOL;
    exit($T['fail'] ? 1 : 0);
}

function t_request($srv, $path, $method = 'POST', $fields = null, $host = null, $headers = [], $cookie = null) {
    $method = strtoupper($method);
    $body = null;
    if ($fields !== null) {
        if (is_array($fields)) {
            $body = http_build_query($fields);
            $headers[] = 'Content-Type: application/x-www-form-urlencoded';
        } else $body = (string)$fields;
    }
    if ($cookie !== null && $cookie !== '') $headers[] = 'Cookie: '.$cookie;
    $host = $host ?: '127.0.0.1:'.$srv['port'];
    $lines = [$method.' '.$path.' HTTP/1.1', 'Host: '.$host, 'Connection: close', 'User-Agent: mediahub-tests/1'];
    foreach ($headers as $h) if (stripos($h, 'Host:') !== 0) $lines[] = $h;
    if ($body !== null) $lines[] = 'Content-Length: '.strlen($body);
    $request = implode("\r\n", $lines)."\r\n\r\n".($body === null ? '' : $body);
    $fp = @fsockopen('127.0.0.1', $srv['port'], $errno, $errstr, 5);
    if (!$fp) throw new RuntimeException('HTTP connect failed: '.$errstr.'. Server log: '.@file_get_contents($srv['log']));
    stream_set_timeout($fp, 20);
    $written = 0;
    while ($written < strlen($request)) {
        $n = fwrite($fp, substr($request, $written));
        if ($n === false || $n === 0) break;
        $written += $n;
    }
    $raw = stream_get_contents($fp);
    $meta = stream_get_meta_data($fp);
    fclose($fp);
    if ($raw === false || trim($raw) === '') throw new RuntimeException('Empty HTTP response from '.$method.' '.$path.($meta['timed_out'] ? ' (timed out)' : '').'. Server log: '.@file_get_contents($srv['log']));
    $split = strpos($raw, "\r\n\r\n");
    if ($split === false) throw new RuntimeException('Malformed HTTP response: '.substr($raw, 0, 200));
    $head = substr($raw, 0, $split);
    $respBody = substr($raw, $split + 4);
    $headLines = explode("\r\n", $head);
    $statusLine = array_shift($headLines);
    $status = preg_match('/^HTTP\/\S+\s+(\d+)/', $statusLine, $m) ? (int)$m[1] : 0;
    $headersOut = [];
    $setCookies = [];
    foreach ($headLines as $line) {
        $p = strpos($line, ':');
        if ($p === false) continue;
        $name = strtolower(trim(substr($line, 0, $p)));
        $value = trim(substr($line, $p + 1));
        $headersOut[$name][] = $value;
        if ($name === 'set-cookie') $setCookies[] = $value;
    }
    if (isset($headersOut['transfer-encoding']) && stripos(implode(',', $headersOut['transfer-encoding']), 'chunked') !== false) {
        $decoded = '';
        $pos = 0;
        while ($pos < strlen($respBody)) {
            $end = strpos($respBody, "\r\n", $pos);
            if ($end === false) break;
            $size = hexdec(trim(substr($respBody, $pos, $end - $pos)));
            if ($size <= 0) break;
            $decoded .= substr($respBody, $end + 2, $size);
            $pos = $end + 2 + $size + 2;
        }
        $respBody = $decoded;
    }
    if (isset($headersOut['content-encoding']) && stripos(implode(',', $headersOut['content-encoding']), 'gzip') !== false) {
        $decoded = @gzdecode($respBody);
        if ($decoded !== false) $respBody = $decoded;
    }
    $json = json_decode($respBody, true);
    return ['status' => $status, 'headers' => $headersOut, 'set_cookies' => $setCookies, 'body' => $respBody, 'json' => is_array($json) ? $json : null];
}

function t_cookie($res, $name) {
    foreach ($res['set_cookies'] as $sc) {
        $first = explode(';', $sc, 2)[0];
        $p = strpos($first, '=');
        if ($p === false) continue;
        if (trim(substr($first, 0, $p)) === $name) return rawurldecode(trim(substr($first, $p + 1)));
    }
    return null;
}

function t_header($res, $name) {
    $name = strtolower($name);
    return isset($res['headers'][$name][0]) ? $res['headers'][$name][0] : '';
}

function t_status_json($res) {
    if (!is_array($res['json'])) {
        t_assert(false, 'Response is not JSON (HTTP '.$res['status'].'): '.substr($res['body'], 0, 300));
        return [];
    }
    return $res['json'];
}
