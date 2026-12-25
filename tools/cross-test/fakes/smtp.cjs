// Hộp thư giả: nhận SMTP trên máy này và ghi mỗi thư thành một file .eml. Không gửi đi đâu.
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');

exports.listen = (port, dir) => {
  fs.mkdirSync(dir, { recursive: true });
  let seq = 0;
  net
    .createServer((socket) => {
      let buffer = '';
      let data = false;
      let to = [];
      const say = (line) => socket.write(line + '\r\n');
      socket.on('error', () => {});
      say('220 qa');
      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        for (;;) {
          if (data) {
            const end = buffer.indexOf('\r\n.\r\n');
            if (end < 0) return;
            fs.writeFileSync(path.join(dir, `${Date.now()}-${++seq}.eml`), `X-QA-To: ${to.join(',')}\r\n${buffer.slice(0, end)}`);
            buffer = buffer.slice(end + 5);
            data = false;
            to = [];
            say('250 stored');
            continue;
          }
          const nl = buffer.indexOf('\r\n');
          if (nl < 0) return;
          const line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 2);
          const cmd = line.slice(0, 4).toUpperCase();
          if (cmd === 'RCPT') to.push(line.replace(/^.*<|>.*$/g, ''));
          if (cmd === 'DATA') {
            data = true;
            say('354 go');
          } else if (cmd === 'QUIT') {
            say('221 bye');
            socket.end();
            return;
          } else say('250 ok');
        }
      });
    })
    .listen(port, '127.0.0.1');
};
