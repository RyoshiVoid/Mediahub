<?php
// Invite link page:  join.php?t=<token>  - the person picks a name + password and is signed in. Needs no sign-in (the invite is the key).
require_once __DIR__.'/Shared/authlib.php';
header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-store'); header('Referrer-Policy: no-referrer');
$t = (string)($_GET['t'] ?? ''); $inv = acct_invite_get($t); $cur = acct_on() ? acct_current() : null;
$h = fn($s) => htmlspecialchars($s, ENT_QUOTES);
$nz = (int)@filemtime(__DIR__.'/Shared/js/nozoom.js');
echo '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"><meta name="theme-color" content="#191919"><meta name="robots" content="noindex"><title>Join</title>'.au_icon_links('').'<script src="Shared/js/nozoom.js?v='.$nz.'"></script><link rel="stylesheet" href="Shared/css/guard.css"><link rel="stylesheet" href="Shared/css/claude.css?v='.(int)@filemtime(__DIR__.'/Shared/css/claude.css').'"></head><body class="au-lockpage">';
if (!$inv) {
    echo '<div class="au-box"><div class="au-logo"></div><h1>Invite not valid</h1><p>This link was already used, has expired or was taken back. Ask for a new one.</p>'.($cur ? '<p><a href="index.php" style="color:inherit">Open the hub</a></p>' : '<p><a href="index.php" style="color:inherit">Sign in</a></p>').'</div></body></html>'; exit;
}
echo '<form class="au-box" id="f" autocomplete="off"><div class="au-logo"></div><h1>Create your account</h1><p style="opacity:.7">You are invited as <b>'.$h($inv['role']).'</b>.</p>'
   . '<input id="d" type="text" maxlength="40" placeholder="Your name (shown to others)" aria-label="Display name" autofocus>'
   . '<input id="n" type="text" maxlength="24" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="username" placeholder="Sign-in name (letters and digits)" aria-label="Sign-in name">'
   . '<input id="p" type="password" autocomplete="new-password" placeholder="Password (8 or more characters)" aria-label="Password">'
   . '<input id="p2" type="password" autocomplete="new-password" placeholder="Password again" aria-label="Password again"><button type="submit">Create account</button><p id="m" role="alert"></p></form>'
   . '<script>var T='.json_encode($t).';document.getElementById("f").onsubmit=function(e){e.preventDefault();var m=document.getElementById("m"),g=function(i){return document.getElementById(i).value};'
   . 'if(g("p")!==g("p2")){m.textContent="The two passwords are different";return}var b=new URLSearchParams();b.set("a","join");b.set("t",T);b.set("name",g("n").trim());b.set("display",g("d").trim());b.set("pw",g("p"));'
   . 'fetch("Shared/api/accounts.php",{method:"POST",body:b,credentials:"same-origin"}).then(function(r){return r.json()}).then(function(d){if(d.ok)location.href="index.php";else m.textContent=d.error||"Could not create the account"}).catch(function(){m.textContent="No connection"})};</script></body></html>';
