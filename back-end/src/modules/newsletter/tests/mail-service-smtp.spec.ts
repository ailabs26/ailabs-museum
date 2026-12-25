import 'reflect-metadata';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:net';
import { afterEach, describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { MailService } from '../services/mail.service';

const MESSAGE = {
  to: 'khach@example.test',
  subject: 'Xác nhận đăng ký',
  html: '<p>Xin chào</p>',
  text: 'Xin chào https://aura.test/confirm',
  headers: { 'List-Unsubscribe': '<https://aura.test/unsubscribe>' },
};

const serviceFor = (smtp: Record<string, unknown>) => new MailService(new ConfigService({
  mail: { from: 'Aura <no-reply@aura.test>', logPreview: false, smtp: { host: null, port: 0, secure: false, user: null, pass: null, ...smtp } },
}));

/** SMTP tối thiểu chạy trong tiến trình: đủ để nodemailer gửi thật một thư. */
async function smtpServer(rcptReply = '250 ok') {
  const received = { data: '', commands: [] as string[] };
  const server: Server = createServer((socket) => {
    let inData = false;
    socket.on('error', () => undefined);
    socket.write('220 test\r\n');
    socket.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      if (inData) {
        received.data += text;
        if (received.data.endsWith('\r\n.\r\n')) { inData = false; socket.write('250 queued\r\n'); }
        return;
      }
      for (const line of text.split('\r\n').filter(Boolean)) {
        received.commands.push(line);
        if (line.startsWith('RCPT')) socket.write(`${rcptReply}\r\n`);
        else if (line === 'DATA') { inData = true; socket.write('354 go\r\n'); }
        else if (line === 'QUIT') socket.end('221 bye\r\n');
        else socket.write('250 ok\r\n');
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, received, port: (server.address() as { port: number }).port };
}

describe('MailService gửi qua SMTP', () => {
  const servers: Server[] = [];
  afterEach(() => { servers.splice(0).forEach((server) => server.close()); });

  it('có SMTP → gửi thật: đúng người gửi/nhận, giữ header List-Unsubscribe', async () => {
    const { server, received, port } = await smtpServer();
    servers.push(server);
    const service = serviceFor({ host: '127.0.0.1', port });
    assert.equal(service.isLive, true);
    await service.send(MESSAGE);
    assert.ok(received.commands.includes('MAIL FROM:<no-reply@aura.test>'));
    assert.ok(received.commands.includes('RCPT TO:<khach@example.test>'));
    assert.match(received.data, /List-Unsubscribe: <https:\/\/aura\.test\/unsubscribe>/);
  });

  it('máy chủ từ chối người nhận → ném lỗi để nơi gọi đếm là thất bại', async () => {
    const { server, port } = await smtpServer('550 no such user');
    servers.push(server);
    await assert.rejects(serviceFor({ host: '127.0.0.1', port }).send(MESSAGE), /550/);
  });

  it('không cho nội dung thư đọc file trên máy chủ', async () => {
    const { server, port } = await smtpServer();
    servers.push(server);
    await assert.rejects(
      serviceFor({ host: '127.0.0.1', port }).send({ ...MESSAGE, html: { path: __filename } as unknown as string }),
      /File access rejected/,
    );
  });
});
