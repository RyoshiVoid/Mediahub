<?php
require __DIR__.'/lib.php';

$sb = t_sandbox();

/* The rule itself, including remote sockets that cannot be produced through the local test server. */
$matrix = t_php_json($sb, <<<'PHP'
require 'Shared/acctlib.php';
$cases = [
    ['direct_loopback',    ['REMOTE_ADDR' => '127.0.0.1', 'HTTP_HOST' => 'localhost'], false, true],
    ['direct_ipv6',        ['REMOTE_ADDR' => '::1', 'HTTP_HOST' => '[::1]:8099'], false, true],
    ['lan_direct',         ['REMOTE_ADDR' => '192.168.1.50', 'HTTP_HOST' => 'localhost'], false, false],
    ['lan_spoof_xff',      ['REMOTE_ADDR' => '192.168.1.50', 'HTTP_HOST' => 'localhost', 'HTTP_X_FORWARDED_FOR' => '127.0.0.1'], true, false],
    ['xff_with_trust',     ['REMOTE_ADDR' => '127.0.0.1', 'HTTP_HOST' => 'localhost', 'HTTP_X_FORWARDED_FOR' => '203.0.113.5'], true, false],
    ['forwarded_with_trust', ['REMOTE_ADDR' => '127.0.0.1', 'HTTP_HOST' => 'localhost', 'HTTP_FORWARDED' => 'for=203.0.113.5'], true, false],
    ['via_header',         ['REMOTE_ADDR' => '127.0.0.1', 'HTTP_HOST' => 'localhost', 'HTTP_VIA' => '1.1 caddy'], false, false],
    ['forwarded_host',     ['REMOTE_ADDR' => '127.0.0.1', 'HTTP_HOST' => 'localhost', 'HTTP_X_FORWARDED_HOST' => 'hub.example.test'], false, false],
    ['public_host',        ['REMOTE_ADDR' => '127.0.0.1', 'HTTP_HOST' => 'hub.example.test'], false, false],
    ['localhost_evil',     ['REMOTE_ADDR' => '127.0.0.1', 'HTTP_HOST' => 'localhost.evil.test'], false, false],
    ['empty_host',         ['REMOTE_ADDR' => '127.0.0.1', 'HTTP_HOST' => ''], false, false],
    ['trust_direct',       ['REMOTE_ADDR' => '127.0.0.1', 'HTTP_HOST' => 'localhost'], true, true],
    ['trust_xff',          ['REMOTE_ADDR' => '127.0.0.1', 'HTTP_HOST' => 'localhost', 'HTTP_X_FORWARDED_FOR' => '203.0.113.5'], true, false],
    ['numeric_loopback',   ['REMOTE_ADDR' => '127.0.0.1', 'HTTP_HOST' => '127.0.0.1:8099'], false, true],
];
$out = [];
foreach ($cases as $c) {
    $_SERVER = $c[1];
    sess_set_trust($c[2]);
    $out[$c[0]] = acct_loopback_owner();
}
sess_set_trust(false);
echo json_encode($out);
PHP, 'loopback owner rule matrix');
if (is_array($matrix)) {
    $expect = [
        'direct_loopback' => true, 'direct_ipv6' => true, 'lan_direct' => false, 'lan_spoof_xff' => false,
        'xff_with_trust' => false, 'forwarded_with_trust' => false, 'via_header' => false, 'forwarded_host' => false,
        'public_host' => false, 'localhost_evil' => false, 'empty_host' => false, 'trust_direct' => true,
        'trust_xff' => false, 'numeric_loopback' => true,
    ];
    foreach ($expect as $k => $v) t_same($matrix[$k] ?? null, $v, 'acct_loopback_owner: '.$k);
}

t_cli_ok($sb, <<<'PHP'
require 'Shared/acctlib.php';
[$id, $e] = acct_enable('owner', 'Owner', 'OwnerPass123');
if (!$id) { fwrite(STDERR, $e); exit(1); }
[$mid, $e] = acct_create('member', 'Member', 'member', 'MemberPass123');
if (!$mid) { fwrite(STDERR, $e); exit(1); }
echo json_encode(['owner' => $id, 'member' => $mid]);
PHP, 'create owner and member accounts');

$srv = t_server($sb);
$PUBLIC = 'hub.example.test';
$XFF = ['X-Forwarded-For: 198.51.100.10'];

$r = t_request($srv, '/tests/lib.php', 'GET', null, 'localhost');
t_same($r['status'], 403, 'the built-in-server router refuses direct access to the tests folder');
$r = t_request($srv, '/tests/test_permissions.php', 'GET', null, 'localhost');
t_same($r['status'], 403, 'test files are not executable through the web server');

function p_status($srv, $host, $headers = [], $cookie = null) {
    $r = t_request($srv, '/Shared/api/accounts.php?a=status', 'GET', null, $host, $headers, $cookie);
    t_same($r['status'], 200, 'status HTTP code for '.$host);
    return t_status_json($r);
}
function p_cookie_login($srv, $host, $headers, $name, $pw, $cookieName) {
    $r = t_request($srv, '/Shared/api/accounts.php', 'POST', ['a' => 'login', 'name' => $name, 'pw' => $pw], $host, $headers);
    t_same($r['status'], 200, 'login '.$name);
    $tok = t_cookie($r, $cookieName);
    t_assert($tok !== null && $tok !== '', 'login sets '.$cookieName.' for '.$name);
    return $cookieName.'='.$tok;
}

$owner = p_cookie_login($srv, $PUBLIC, $XFF, 'owner', 'OwnerPass123', 'hub_acct');
$member = p_cookie_login($srv, $PUBLIC, $XFF, 'member', 'MemberPass123', 'hub_acct');
$g = t_request($srv, '/Shared/api/accounts.php', 'POST', ['a' => 'guest'], $PUBLIC, $XFF);
t_same($g['status'], 200, 'guest sign-in is allowed by default');
$guestTok = t_cookie($g, 'hub_guest');
t_assert($guestTok !== null && preg_match('/^[0-9a-f]{24}$/', $guestTok) === 1, 'guest sign-in sets a guest cookie');
$guest = 'hub_guest='.$guestTok;

/* A direct visit to this computer is the owner; a proxied or public-name visit is not. */
$j = p_status($srv, '127.0.0.1:'.$srv['port']);
t_same($j['me']['role'] ?? null, 'owner', 'direct loopback is the owner without an account cookie');
t_same($j['me']['via'] ?? null, 'loopback', 'direct loopback owner is marked via loopback');
t_same($j['loopback'] ?? null, true, 'status reports loopback for a direct loopback visit');
t_same($j['me']['name'] ?? null, 'owner', 'the owner account is used for a direct loopback visit');
t_same($j['can_enable'] ?? null, false, 'can_enable is false once an owner exists');

$j = p_status($srv, 'localhost');
t_same($j['me']['role'] ?? null, 'owner', 'Host localhost is the owner');
$j = p_status($srv, '[::1]:8099');
t_same($j['me']['role'] ?? null, 'owner', 'Host [::1] is the owner');

foreach ([
    'public host, no proxy headers' => [$PUBLIC, [], null],
    'localhost.evil.test' => ['localhost.evil.test', [], null],
    'public host with X-Forwarded-For' => ['localhost', $XFF, null],
    'public host with Forwarded' => ['localhost', ['Forwarded: for=198.51.100.10;proto=https'], null],
    'public host with Via' => ['localhost', ['Via: 1.1 caddy'], null],
    'public host with X-Forwarded-Proto' => ['localhost', ['X-Forwarded-Proto: https'], null],
    'public host with X-Forwarded-Host' => ['localhost', ['X-Forwarded-Host: '.$PUBLIC], null],
    'public host with X-Real-IP' => ['localhost', ['X-Real-IP: 198.51.100.10'], null],
    'public host with CF-Connecting-IP' => ['localhost', ['CF-Connecting-IP: 198.51.100.10'], null],
] as $label => $case) {
    $j = p_status($srv, $case[0], $case[1], $case[2]);
    t_same($j['me'] ?? null, null, $label.' is not the owner');
    t_same($j['loopback'] ?? null, false, $label.' is not loopback');
}

$j = p_status($srv, 'localhost', $XFF, $owner);
t_same($j['me']['role'] ?? null, 'owner', 'an owner account cookie works through a tunnel');
t_same($j['me']['via'] ?? null, 'cookie', 'tunnel owner is marked via cookie, not loopback');
t_same($j['loopback'] ?? null, false, 'a proxied visit is not loopback even with an owner cookie');

t_same(p_status($srv, $PUBLIC, $XFF)['me'] ?? null, null, 'anonymous public status has no user');
t_same(p_status($srv, $PUBLIC, $XFF, $guest)['me']['role'] ?? null, 'guest', 'guest cookie gives guest role through a tunnel');
t_same(p_status($srv, $PUBLIC, $XFF, $member)['me']['role'] ?? null, 'member', 'member cookie gives member role through a tunnel');

/* The owner-only backup export, through every identity path. */
$r = t_request($srv, '/Shared/api/backup.php?a=export', 'GET', null, 'localhost');
t_same($r['status'], 200, 'direct loopback can export a backup');
$export = t_status_json($r);
t_same($export['app'] ?? null, 'media-hub-backup', 'backup export returns the backup envelope');
t_same($export['v'] ?? null, 1, 'backup export version is 1');

foreach ([
    'anonymous through a tunnel' => [$PUBLIC, $XFF, null, 401],
    'member through a tunnel' => [$PUBLIC, $XFF, $member, 403],
    'guest through a tunnel' => [$PUBLIC, $XFF, $guest, 403],
    'owner through a tunnel' => [$PUBLIC, $XFF, $owner, 200],
] as $label => $c) {
    $r = t_request($srv, '/Shared/api/backup.php?a=export', 'GET', null, $c[0], $c[1], $c[2]);
    t_same($r['status'], $c[3], 'backup export for '.$label);
}

/* A write endpoint that needs a member (Video: adding a tag), and a read endpoint a guest may use. */
$r = t_request($srv, '/Video/api.php?a=tag', 'POST', ['id' => '999', 'tag' => 'alpha'], $PUBLIC, $XFF);
t_same($r['status'], 401, 'anonymous tag edit is refused');
$r = t_request($srv, '/Video/api.php?a=tag', 'POST', ['id' => '999', 'tag' => 'alpha'], $PUBLIC, $XFF, $guest);
t_same($r['status'], 403, 'guest tag edit is refused');
t_same(t_status_json($r)['role'] ?? null, 'guest', 'guest refusal reports the guest role');
$r = t_request($srv, '/Video/api.php?a=tag', 'POST', ['id' => '999', 'tag' => 'alpha'], $PUBLIC, $XFF, $member);
t_same($r['status'], 200, 'member reaches the tag action (the empty id is answered by the action)');
t_assert(isset(t_status_json($r)['error']), 'member tag action answers with a normal not-found error');

$r = t_request($srv, '/Video/api.php?a=types', 'GET', null, $PUBLIC, $XFF, $guest);
t_same($r['status'], 200, 'guest can read Video tag types');
t_assert(is_array(t_status_json($r)['types'] ?? null), 'guest read returns types');

/* Owner-only account management: invites can be created only by the owner account. */
foreach ([
    'owner' => [$owner, 200],
    'member' => [$member, 403],
    'guest' => [$guest, 401],
    'anonymous' => [null, 401],
] as $label => $c) {
    $r = t_request($srv, '/Shared/api/accounts.php', 'POST', ['a' => 'invite_create', 'role' => 'member', 'note' => 'test', 'days' => '3'], $PUBLIC, $XFF, $c[0]);
    t_same($r['status'], $c[1], 'invite_create for '.$label);
    if ($c[1] === 200) t_assert(!empty(t_status_json($r)['token']), 'owner invitation returns a token');
}

/* trust_proxy changes the visitor address for logs / limits; it must never change who is owner. */
$j = p_status($srv, $PUBLIC, $XFF, $guest);
t_same($j['me']['role'] ?? null, 'guest', 'guest with trust_proxy off stays a guest');
t_same($j['lan'] ?? null, true, 'without trust_proxy the socket address is used (loopback is LAN)');
t_same($j['warn_http'] ?? null, false, 'without trust_proxy there is no public-HTTP warning for loopback');

$r = t_request($srv, '/Shared/api/accounts.php', 'POST', ['a' => 'trust_proxy', 'on' => '1'], 'localhost');
t_same($r['status'], 200, 'direct loopback owner can enable trust_proxy');
t_same(t_status_json($r)['trust_proxy'] ?? null, true, 'trust_proxy enabled');

$j = p_status($srv, $PUBLIC, $XFF, $guest);
t_same($j['me']['role'] ?? null, 'guest', 'guest with trust_proxy on stays a guest');
t_same($j['lan'] ?? null, false, 'trust_proxy makes the forwarded visitor address the visitor address');
t_same($j['warn_http'] ?? null, true, 'public plain-HTTP guest gets the warning after trust_proxy is on');
t_same(p_status($srv, 'localhost', $XFF)['me'] ?? null, null, 'forwarded request is still not the owner with trust_proxy on');
t_same(p_status($srv, 'localhost')['me']['role'] ?? null, 'owner', 'direct loopback is still the owner with trust_proxy on');
$j = p_status($srv, $PUBLIC, $XFF, $owner);
t_same($j['me']['role'] ?? null, 'owner', 'owner account cookie still works through a tunnel with trust_proxy on');
t_same(p_status($srv, 'localhost')['trust_proxy'] ?? null, true, 'owner status reports trust_proxy on');

$r = t_request($srv, '/Shared/api/accounts.php', 'POST', ['a' => 'trust_proxy', 'on' => '0'], 'localhost');
t_same($r['status'], 200, 'direct loopback owner can disable trust_proxy');
t_same(p_status($srv, 'localhost')['trust_proxy'] ?? null, false, 'trust_proxy disabled again');

/* Turning guest access off locks out guests, without affecting accounts. */
$r = t_request($srv, '/Shared/api/accounts.php', 'POST', ['a' => 'guest_access', 'on' => '0'], 'localhost');
t_same($r['status'], 200, 'owner can disable guest access');
$j = p_status($srv, $PUBLIC, $XFF, $guest);
t_same($j['me'] ?? null, null, 'guest cookie is ignored when guest access is off');
t_same($j['guest_access'] ?? null, false, 'status reports guest access off');
$r = t_request($srv, '/Shared/api/accounts.php', 'POST', ['a' => 'guest'], $PUBLIC, $XFF);
t_same($r['status'], 403, 'new guest sign-in is refused when guest access is off');
t_same(p_status($srv, $PUBLIC, $XFF, $owner)['me']['role'] ?? null, 'owner', 'owner account still works with guest access off');
$r = t_request($srv, '/Shared/api/accounts.php', 'POST', ['a' => 'guest_access', 'on' => '1'], 'localhost');
t_same($r['status'], 200, 'owner can enable guest access again');
t_same(p_status($srv, $PUBLIC, $XFF, $guest)['me']['role'] ?? null, 'guest', 'guest cookie works again after re-enabling guest access');

t_done('permissions');
