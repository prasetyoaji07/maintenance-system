const BASE = 'http://localhost:5001';

function tanya(pertanyaan, sembunyi) {
  return new Promise((resolve) => {
    process.stdout.write(pertanyaan);
    const stdin = process.stdin;
    let teks = '';
    if (sembunyi && stdin.isTTY) stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (potongan) => {
      for (const c of potongan) {
        if (c === '\r' || c === '\n') {
          if (sembunyi && stdin.isTTY) stdin.setRawMode(false);
          stdin.pause();
          stdin.removeListener('data', onData);
          process.stdout.write('\n');
          resolve(teks);
          return;
        } else if (c === '\u0003') {
          process.exit(1);
        } else if (c === '\b' || c === '\u007f') {
          teks = teks.slice(0, -1);
        } else {
          teks += c;
        }
      }
    };
    stdin.on('data', onData);
  });
}

async function login(email, password) {
  try {
    const r = await fetch(BASE + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(15000),
    });
    const j = await r.json().catch(() => ({}));
    return { status: r.status, token: r.status === 200 && j.token ? j.token : null };
  } catch (e) {
    return { status: 'ERROR', token: null };
  }
}

async function ambil(path, token) {
  const mulai = Date.now();
  try {
    const r = await fetch(BASE + path, {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(120000),
    });
    const body = await r.json().catch(() => null);
    return { status: r.status, body, detik: ((Date.now() - mulai) / 1000).toFixed(1) };
  } catch (e) {
    return { status: 'ERROR', body: null, detik: '-' };
  }
}

async function main() {
  console.log('Uji sementara insight dan bulanan (hanya login + GET).');
  const eF = await tanya('Email Flick: ', false);
  const pF = await tanya('Password Flick (tidak tampil): ', true);
  const eR = await tanya('Email Raphinha: ', false);
  const pR = await tanya('Password Raphinha (tidak tampil): ', true);

  const flick = await login(eF.trim(), pF);
  const raph = await login(eR.trim(), pR);
  console.log('\nLogin Flick:', flick.status, '| Login Raphinha:', raph.status);

  if (raph.token) {
    for (const p of ['/analisis/insight', '/analisis/bulanan']) {
      const h = await ambil(p, raph.token);
      console.log('[Raphinha]', p, '->', h.status);
    }
  }
  if (!flick.token) return;

  for (const n of [1, 2]) {
    const h = await ambil('/analisis/insight', flick.token);
    console.log(`\n[Flick insight panggilan ${n}] status ${h.status} (${h.detik} detik)`);
    if (h.body && h.body.insight) {
      const ai = h.body.insight.filter((i) => i.sumber === 'ai').length;
      console.log('  kalimat:', h.body.insight.length, '| ai:', ai, '| template:', h.body.insight.length - ai, '| dari_cache:', h.body.dari_cache);
      for (const i of h.body.insight) console.log(`  (${i.sumber}) ${i.kunci}: ${i.kalimat}`);
      if (n === 1) console.log('  fakta:', JSON.stringify(h.body.fakta));
    }
  }

  const b = await ambil('/analisis/bulanan', flick.token);
  console.log(`\n[Flick bulanan] status ${b.status} (${b.detik} detik)`);
  if (b.body && Array.isArray(b.body.total)) {
    const t = b.body.total;
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    console.log('  jumlah bulan:', t.length, '| ', b.body.bulan[0], 'sampai', b.body.bulan[t.length - 1]);
    console.log('  12 bulan pertama (sebelumnya):', sum(t.slice(0, 12)), '| 12 bulan terakhir:', sum(t.slice(12)));
    console.log('  jumlah baris mesin:', b.body.mesin.length);
  }
}

main().then(() => process.exit(0));