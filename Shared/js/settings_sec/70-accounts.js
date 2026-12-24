  panes.push({id: 'accounts', icon: 'user', title: 'Accounts', sub: 'Everybody is the owner (this computer), a member or guest with an account, or a guest without one. Every account keeps its own favourites, recently watched, bookmarks and positions.', build: function () {
    var box = el('div', {class: 'panel'}), S = null, AAPI = 'Shared/api/accounts.php';
    function api(o) { return fetch(AAPI, {method: 'POST', body: new URLSearchParams(o), credentials: 'same-origin'}).then(function (r) { return r.json(); }).catch(function () { return {error: 'Network error'}; }); }
    function load() { return fetch(AAPI + '?a=status', {cache: 'no-store', credentials: 'same-origin'}).then(function (r) { return r.json(); }).then(function (d) { S = d; draw(); }).catch(function () { box.textContent = 'Could not load the accounts.'; }); }
    function merge(d) { if (d.error) return say(d.error); ['users', 'invites', 'public_url', 'guest_access', 'trust_proxy'].forEach(function (k) { if (k in d) S[k] = d[k]; }); draw(); }
    function when(t) { if (!t) return 'never'; var d = new Date(t * 1000); return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}); }
    function base() {
      if (S.public_url) return S.public_url;
      var h = location.hostname; if (h !== 'localhost' && h !== '127.0.0.1' && h !== '[::1]' && h !== '::1') return location.origin;
      return S.guess ? location.protocol + '//' + S.guess + (location.port ? ':' + location.port : '') : location.origin;
    }
    function linkFor(path) { var dir = location.pathname.replace(/[^\/]*$/, ''); return base().replace(/\/$/, '') + dir + path; }
    function popup(title, hint, inputs, label, send) {
      var d = el('dialog', {class: 'm-form'}), msg = el('p', {class: 'dnote', role: 'alert'});
      var ok = el('button', {type: 'submit', class: 'btn primary'}, label), no = el('button', {type: 'button', class: 'btn', onclick: function () { d.close(); }}, 'Cancel');
      var f = el('form', {}, [el('h3', {}, title), el('p', {class: 'dnote'}, hint)].concat(inputs, [msg, el('div', {class: 'm-form-btns'}, [no, ok])]));
      f.onsubmit = function (e) { e.preventDefault(); msg.textContent = ''; var q = send(function (m) { msg.textContent = m; }); if (q) q.then(function (r) { if (r.error) msg.textContent = r.error; else d.close(); }); };
      d.appendChild(f); d.addEventListener('close', function () { d.remove(); }); document.body.appendChild(d); d.showModal();
    }
    function ownerForm() {
      var dn = field('Your name (shown)', 'text'), nm = field('Your sign-in name', 'text'), p1 = field('Password (8 or more)'), p2 = field('Password again');
      nm.autocomplete = 'username'; p1.autocomplete = p2.autocomplete = 'new-password';
      popup('Create your owner account', 'Name: letters, digits . - _  \u00b7  password: 8 or more characters.', [dn, nm, p1, p2], 'Create', function (fail) {
        if (p1.value !== p2.value) return fail('The two passwords are different');
        return api({a: 'enable', name: nm.value.trim(), display: dn.value.trim(), pw: p1.value}).then(function (d) { if (!d.error) location.reload(); return d; });
      });
    }
    function toggle(on, fn) { var b = el('button', {type: 'button', class: 'btn small' + (on ? ' primary' : ''), onclick: fn}, on ? 'On' : 'Off'); return b; }
    window.HubOwnerForm = ownerForm;
    window.HubAccountForm = function (name, done) {   // the Profile section's button: both in one popup
      var dn = field('Your name (shown)', 'text'), cur = field('Current password'), n1 = field('New password'), n2 = field('New password again');
      dn.value = name; dn.maxLength = 40; cur.autocomplete = 'current-password'; n1.autocomplete = n2.autocomplete = 'new-password';
      popup('Name and password', 'Leave the password boxes empty to keep your password.', [dn, cur, n1, n2], 'Save', function (fail) {
        if (n1.value !== n2.value) return fail('The two passwords are different');
        return api({a: 'me_display', display: dn.value}).then(function (d) {
          if (d.error || !n1.value) return d;
          return api({a: 'me_password', cur: cur.value, pw: n1.value});
        }).then(function (d) { if (!d.error) { say('Saved'); load(); done(); } return d; });
      });
      return true;
    };
    function draw() {
      box.innerHTML = ''; if (!S) return;
      var me = S.me, owner = me && me.role === 'owner', real = me && me.real;
      if (me) box.appendChild(el('div', {class: 'kv'}, [el('div', {}, 'You'), el('div', {}, me.display + (real ? '  (' + me.name + ', ' + me.role + ')' : me.via === 'loopback' ? '  \u2014 the owner: this computer needs no sign-in' : '  \u2014 a guest without an account') )]));
      if (S.warn_http) box.appendChild(el('p', {class: 'dnote', style: 'color:#f59e0b;margin:8px 0'}, 'You are using plain http from outside your own network: passwords and the sign-in cookie can be read on the way. ' + (owner ? 'Put the hub behind HTTPS (see the advice below).' : 'Ask the owner to put the hub behind HTTPS.')));
      if (!real) {
        if (S.can_enable) {   // this computer, no owner account yet
          box.appendChild(el('p', {class: 'dnote', style: 'margin:10px 0'}, 'This computer is the owner already. Make your own account to be the owner on your phone and other computers too, and to invite friends. Everything you already have stays yours.'));
          box.appendChild(btn('Create the owner account', ownerForm, 'primary'));
        } else if (me && me.role === 'guest') {
          box.appendChild(row('Sign in', 'You are a guest. With an account your favourites and positions stay with your name on every device. Ask the owner for an invite link to make one.', btn('Sign in', function () {
            var ln = field('Name', 'text'), lp = field('Password'); ln.autocomplete = 'username'; lp.autocomplete = 'current-password';
            popup('Sign in', 'Your sign-in name and password.', [ln, lp], 'Sign in', function () { return api({a: 'login', name: ln.value.trim(), pw: lp.value}).then(function (d) { if (!d.error) location.reload(); return d; }); });
          })));
        }
        if (me && me.role === 'guest') box.appendChild(btn('Stop being a guest', function () { api({a: 'logout'}).then(function () { location.href = 'index.php'; }); }));
        if (!owner) return;
      }
      if (real) {
        box.appendChild(row('Your displayed name', me.display, btn('Change name', function () {
          var dn2 = field('Your name (shown)', 'text'); dn2.value = me.display; dn2.maxLength = 40;
          popup('Change your name', 'This is what other people see.', [dn2], 'Save', function () { return api({a: 'me_display', display: dn2.value}).then(function (d) { if (!d.error) { say('Saved'); load(); } return d; }); });
        })));
        box.appendChild(row('Password', 'Every other device of yours has to sign in again afterwards.', btn('Change password', function () {
          var cur = field('Current password'), n1 = field('New password'), n2 = field('New password again');
          cur.autocomplete = 'current-password'; n1.autocomplete = n2.autocomplete = 'new-password';
          popup('Change password', 'Password: 8 or more characters.', [cur, n1, n2], 'Change', function (fail) {
            if (n1.value !== n2.value) return fail('The two passwords are different');
            return api({a: 'me_password', cur: cur.value, pw: n1.value}).then(function (d) { if (!d.error) say('Password changed'); return d; });
          });
        })));
        if (me.via !== 'loopback') box.appendChild(btn('Sign out', function () { api({a: 'logout'}).then(function () { location.href = 'index.php'; }); }));
      }
      if (!owner) { box.appendChild(el('p', {class: 'dnote', style: 'margin-top:10px'}, me.role === 'guest' ? 'You are a guest: you can watch and read, and keep your own favourites and positions.' : 'You are a member: you can watch, read, tag, comment and download, and suggest dictionary entries. Deleting, renaming, sorting and the server\u2019s settings are for the owner.')); return; }

      box.appendChild(el('h4', {style: 'margin:18px 0 6px'}, 'People'));
      (S.users || []).forEach(function (u) {
        var tools = [];
        if (u.role !== 'owner') {
          tools.push(sel([['member', 'Member'], ['guest', 'Guest']], u.role, function (v) { api({a: 'user_role', id: u.id, role: v}).then(merge); }));
          tools.push(btn(u.disabled ? 'Allow again' : 'Block', function () { api({a: u.disabled ? 'user_enable' : 'user_disable', id: u.id}).then(merge); }));
          tools.push(btn('Remove', function () { if (confirm('Remove ' + u.display + '? Their favourites and positions stay on disk in storage/s/' + u.sid + '/.')) api({a: 'user_delete', id: u.id}).then(merge); }, 'danger'));
        }
        tools.push(btn('New password', function () { var v = prompt('New password for ' + u.display + ' (8 or more characters):'); if (v) api({a: 'user_password', id: u.id, pw: v}).then(function (d) { say(d.error || 'Password set'); }); }));
        box.appendChild(row(u.display + (u.disabled ? '  (blocked)' : ''), u.name + '  \u00b7  ' + u.role + '  \u00b7  last seen ' + when(u.last), el('div', {style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center'}, tools)));
      });
      box.appendChild(el('h4', {style: 'margin:18px 0 6px'}, 'Invite someone'));
      var role = sel([['member', 'Member: watch, read, tag, comment, download'], ['guest', 'Guest: watch and read only']], 'member', function () {}), note = el('input', {type: 'text', class: 'setsel', placeholder: 'Who is it for? (a note for you)', maxlength: 60});
      var days = sel([['1', '1 day'], ['7', '7 days'], ['30', '30 days']], '7', function () {});
      box.appendChild(row('New invite', 'The link works once. Send it to the person; he picks his own name and password.', el('div', {style: 'display:flex;flex-direction:column;gap:8px'}, [role, note, days, btn('Make invite link', function () {
        api({a: 'invite_create', role: role.value, note: note.value, days: days.value}).then(function (d) {
          if (d.error) return say(d.error); merge(d);
          var url = linkFor(d.path), inp = el('input', {type: 'text', class: 'setsel', readonly: 'readonly', value: url, style: 'width:100%'}); inp.onfocus = function () { inp.select(); };
          box.appendChild(el('div', {class: 'panel', style: 'margin-top:10px'}, [el('p', {class: 'dnote'}, 'Copy this link now; it cannot be shown again.'), inp, btn('Copy', function () { inp.select(); try { navigator.clipboard.writeText(url).then(function () { say('Copied'); }, function () { document.execCommand('copy'); say('Copied'); }); } catch (e) { document.execCommand('copy'); say('Copied'); } })]));
        });
      }, 'primary')])));
      (S.invites || []).forEach(function (i) {
        box.appendChild(row('Open invite: ' + (i.note || i.role), i.role + '  \u00b7  valid until ' + when(i.expires), btn('Take back', function () { api({a: 'invite_revoke', id: i.id}).then(merge); }, 'danger')));
      });
      box.appendChild(el('h4', {style: 'margin:18px 0 6px'}, 'Access'));
      box.appendChild(row('Guests without an account', 'The sign-in page shows a \u201cContinue as guest\u201d button. Guests can watch and read, with favourites and positions of their own on that device. Switch it off to let only people with an invite in.', toggle(S.guest_access, function () { api({a: 'guest_access', on: S.guest_access ? '0' : '1'}).then(merge); })));
      var pu = el('input', {type: 'text', class: 'setsel', value: S.public_url || '', placeholder: base(), style: 'min-width:240px'});
      box.appendChild(row('Address your friends use', 'Used to build invite links. Leave empty to use the address in this browser\u2019s bar (\u201clocalhost\u201d does not work for friends: then the computer\u2019s network address is guessed). Example: http://192.168.1.20:8099 or https://hub.example.com', el('div', {style: 'display:flex;gap:8px;flex-wrap:wrap'}, [pu, btn('Save', function () { api({a: 'public_url', url: pu.value}).then(merge); })])));
      box.appendChild(row('Library folders', 'Add videos or manga from other folders of this computer.', btn('Open', function () { location.href = 'folders.php'; })));
      box.appendChild(row('A proxy or tunnel runs on this computer', 'Turn this on when Caddy, a Cloudflare Tunnel or similar runs on the SAME computer and passes visitors to the hub. Then the hub reads the visitor\u2019s real address from it. Off is right for everything else: with it off, a visitor who comes through such a proxy is never mistaken for this computer (the owner).', toggle(S.trust_proxy, function () { api({a: 'trust_proxy', on: S.trust_proxy ? '0' : '1'}).then(merge); })));
      box.appendChild(el('p', {class: 'dnote', style: 'margin-top:14px'}, 'On the internet: use HTTPS. Without it passwords and sign-in cookies travel as readable text. The easy ways: a Cloudflare Tunnel or Tailscale Funnel (they add HTTPS for you), or Caddy in front of the hub (one line: caddy reverse-proxy --from hub.example.com --to 127.0.0.1:8099). Do not open the plain http port of your router to the internet.'));
    }
    load();
    return [box];
  }});

  return panes;
};
