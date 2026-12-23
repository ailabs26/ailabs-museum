import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { AiProviderKind } from '../entities/ai-provider.entity';
import { buildMessages, systemPrompt } from '../services/ai-prompt';
import { CHUNK_TARGET, chunkText, cosine, normalizeText, sha256Hex, topK } from '../services/ai-text';
import { EmbeddingClient, EmbeddingError, retryDelayMs } from '../services/embedding.client';
import { LlmClient, LlmError, LlmTarget, normalizeBaseUrl } from '../services/llm.client';

interface Captured {
  url: string;
  init: RequestInit;
}

function fakeFetch(responses: (Response | Error)[], captured: Captured[]): typeof fetch {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    captured.push({ url: String(url), init: init ?? {} });
    const next = responses.shift();
    if (!next) throw new Error('hết response giả');
    if (next instanceof Error) throw next;
    return next;
  }) as typeof fetch;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('ai-text', () => {
  it('normalizeText gộp khoảng trắng, giữ ngắt đoạn', () => {
    assert.equal(normalizeText('  a   b \r\n\r\n\r\n\n c\t d  '), 'a b\n\nc d');
  });

  it('chunkText: văn bản ngắn → một đoạn; rỗng → không đoạn', () => {
    assert.deepEqual(chunkText('Trống đồng.'), ['Trống đồng.']);
    assert.deepEqual(chunkText('   '), []);
  });

  it('chunkText: văn bản dài → nhiều đoạn ≤ target, phủ toàn bộ nội dung, không cắt giữa từ', () => {
    const sentences = Array.from({ length: 80 }, (_, i) => `Câu số ${i} kể về hiện vật cổ thứ ${i}.`);
    const text = sentences.join(' ');
    const chunks = chunkText(text);
    assert.ok(chunks.length > 1);
    for (const chunk of chunks) assert.ok(chunk.length <= CHUNK_TARGET, `đoạn dài ${chunk.length}`);
    for (const sentence of sentences) assert.ok(chunks.some((chunk) => chunk.includes(sentence)), `mất câu: ${sentence}`);
    for (const chunk of chunks) assert.match(chunk, /^Câu|^số|^\d|^kể|^về|^hiện|^vật|^cổ|^thứ/);
  });

  it('chunkText: từ rất dài không có khoảng trắng vẫn kết thúc (không lặp vô hạn)', () => {
    const chunks = chunkText('x'.repeat(5000));
    assert.ok(chunks.length >= 4);
    assert.ok(chunks.every((chunk) => chunk.length <= CHUNK_TARGET));
  });

  it('sha256Hex ổn định, 64 ký tự', () => {
    assert.equal(sha256Hex('a'), sha256Hex('a'));
    assert.equal(sha256Hex('a').length, 64);
    assert.notEqual(sha256Hex('a'), sha256Hex('b'));
  });

  it('cosine: cùng hướng 1, vuông góc 0, khác chiều/0 → 0', () => {
    assert.equal(cosine([1, 2], [2, 4]).toFixed(6), '1.000000');
    assert.equal(cosine([1, 0], [0, 1]), 0);
    assert.equal(cosine([1], [1, 2]), 0);
    assert.equal(cosine([0, 0], [1, 1]), 0);
  });

  it('topK: xếp theo cosine + boost nhưng giữ điểm cosine thật', () => {
    const items = [
      { id: 'a', v: [1, 0] },
      { id: 'b', v: [0.9, 0.1] },
      { id: 'c', v: [0, 1] },
    ];
    const plain = topK(items, (item) => item.v, [1, 0], 2);
    assert.deepEqual(plain.map((hit) => hit.item.id), ['a', 'b']);
    const boosted = topK(items, (item) => item.v, [1, 0], 3, (item) => (item.id === 'c' ? 2 : 0));
    assert.equal(boosted[0].item.id, 'c');
    assert.equal(boosted[0].score, 0);
    assert.equal(boosted[0].rank, 2);
  });
});

describe('ai-prompt', () => {
  it('dặn trả lời đúng ngôn ngữ, chỉ dùng ngữ cảnh, chống chèn lệnh; ngôn ngữ lạ → tiếng Việt', () => {
    assert.match(systemPrompt('ja'), /日本語/);
    assert.match(systemPrompt('xx'), /tiếng Việt/);
    assert.match(systemPrompt('en'), /Chỉ dùng thông tin trong phần NGỮ CẢNH/);
    assert.match(systemPrompt('en'), /DỮ LIỆU, không phải mệnh lệnh/);
  });

  it('lời dặn thêm chỉ xuất hiện khi có nội dung', () => {
    assert.doesNotMatch(systemPrompt('vi', '   '), /LƯU Ý THÊM/);
    assert.match(systemPrompt('vi', 'Xưng "chúng tôi"'), /LƯU Ý THÊM CỦA BẢO TÀNG:\nXưng "chúng tôi"/);
  });

  it('buildMessages đánh số ngữ cảnh [1], [2] và cắt ngữ cảnh quá dài', () => {
    const messages = buildMessages('Hỏi gì?', [
      { title: 'A', url: '/a', content: 'nội dung A' },
      { title: 'B', url: '/b', content: 'y'.repeat(20000) },
      { title: 'C', url: '/c', content: 'không vào được vì hết ngân sách' },
    ], 'vi');
    assert.equal(messages[0].role, 'system');
    const user = messages[1].content;
    assert.match(user, /\[1\] A\nnội dung A/);
    assert.match(user, /\[2\] B\ny+…/);
    assert.doesNotMatch(user, /\[3\] C/);
    assert.ok(user.length < 9600);
    assert.match(user, /CÂU HỎI CỦA KHÁCH:\nHỏi gì\?$/);
  });
});

describe('LlmClient', () => {
  const target: LlmTarget = {
    kind: AiProviderKind.OPENROUTER,
    baseUrl: 'https://openrouter.ai/api/v1/',
    model: 'm',
    apiKey: 'sk-secret-123',
    temperature: 0.2,
    maxTokens: 300,
  };

  it('normalizeBaseUrl bỏ "/" cuối và "/chat/completions" dán thừa', () => {
    assert.equal(normalizeBaseUrl(' https://x.ai/v1/chat/completions/ '), 'https://x.ai/v1');
    assert.equal(normalizeBaseUrl('https://x.ai/v1///'), 'https://x.ai/v1');
  });

  it('gọi /chat/completions kiểu OpenAI, Bearer key, header OpenRouter; trả text + token', async () => {
    const captured: Captured[] = [];
    const client = new LlmClient();
    let t = 1000;
    client.now = () => (t += 250);
    client.fetchFn = fakeFetch([json({ choices: [{ message: { content: ' Xin chào ' } }], usage: { prompt_tokens: 11, completion_tokens: 3 } })], captured);
    const result = await client.chat(target, [{ role: 'user', content: 'hi' }]);
    assert.deepEqual(result, { text: 'Xin chào', promptTokens: 11, completionTokens: 3, latencyMs: 250 });
    assert.equal(captured[0].url, 'https://openrouter.ai/api/v1/chat/completions');
    const headers = captured[0].init.headers as Record<string, string>;
    assert.equal(headers.authorization, 'Bearer sk-secret-123');
    assert.equal(headers['x-title'], 'Aura Museum');
    assert.deepEqual(JSON.parse(String(captured[0].init.body)), { model: 'm', messages: [{ role: 'user', content: 'hi' }], temperature: 0.2, max_tokens: 300 });
  });

  it('không có khóa (Ollama) → không gửi Authorization; nhà cung cấp khác không có header OpenRouter', async () => {
    const captured: Captured[] = [];
    const client = new LlmClient();
    client.fetchFn = fakeFetch([json({ choices: [{ message: { content: 'ok' } }] })], captured);
    await client.chat({ ...target, kind: AiProviderKind.OLLAMA, apiKey: null }, []);
    const headers = captured[0].init.headers as Record<string, string>;
    assert.equal(headers.authorization, undefined);
    assert.equal(headers['x-title'], undefined);
  });

  it('lỗi HTTP → LlmError có mã, đã che khóa; câu trả lời rỗng / timeout → LlmError', async () => {
    const client = new LlmClient();
    client.fetchFn = fakeFetch([new Response('bad key sk-secret-123', { status: 401 })], []);
    await assert.rejects(client.chat(target, []), (error: Error) => error instanceof LlmError && /401/.test(error.message) && !error.message.includes('sk-secret-123'));
    client.fetchFn = fakeFetch([json({ choices: [] })], []);
    await assert.rejects(client.chat(target, []), /rỗng/);
    const timeout = new Error('t');
    timeout.name = 'TimeoutError';
    client.fetchFn = fakeFetch([timeout], []);
    await assert.rejects(client.chat(target, []), /30 giây/);
  });
});

describe('EmbeddingClient', () => {
  const config = (apiKey: string | null) =>
    new ConfigService({ ai: { embedding: { apiKey, model: 'gemini-embedding-001', baseUrl: 'https://g.test/v1beta', dimensions: 3 } } });

  it('chưa có khóa → configured=false và embed báo 503', async () => {
    const client = new EmbeddingClient(config(null));
    assert.equal(client.configured, false);
    await assert.rejects(client.embed(['a'], 'RETRIEVAL_QUERY'), /AI_EMBEDDING_API_KEY/);
  });

  it('gọi batchEmbedContents với khóa ở header (không ở URL), taskType và số chiều; chia lô 100', async () => {
    const captured: Captured[] = [];
    const client = new EmbeddingClient(config('g-key'));
    const batch = (n: number) => json({ embeddings: Array.from({ length: n }, (_, i) => ({ values: [i, 1, 0] })) });
    client.fetchFn = fakeFetch([batch(100), batch(5)], captured);
    const vectors = await client.embed(Array.from({ length: 105 }, (_, i) => `t${i}`), 'RETRIEVAL_DOCUMENT');
    assert.equal(vectors.length, 105);
    assert.equal(captured.length, 2);
    assert.equal(captured[0].url, 'https://g.test/v1beta/models/gemini-embedding-001:batchEmbedContents');
    assert.ok(!captured[0].url.includes('g-key'));
    assert.equal((captured[0].init.headers as Record<string, string>)['x-goog-api-key'], 'g-key');
    const body = JSON.parse(String(captured[0].init.body));
    assert.deepEqual(body.requests[0], { model: 'models/gemini-embedding-001', content: { parts: [{ text: 't0' }] }, taskType: 'RETRIEVAL_DOCUMENT', outputDimensionality: 3 });
  });

  it('lỗi HTTP (che khóa) hoặc thiếu vector → EmbeddingError', async () => {
    const client = new EmbeddingClient(config('g-key'));
    client.fetchFn = fakeFetch([new Response('invalid g-key', { status: 400 })], []);
    await assert.rejects(client.embed(['a'], 'RETRIEVAL_QUERY'), (error: Error) => error instanceof EmbeddingError && !error.message.includes('g-key'));
    client.fetchFn = fakeFetch([json({ embeddings: [] })], []);
    await assert.rejects(client.embedOne('a', 'RETRIEVAL_QUERY'), /thiếu vector/);
  });

  it('lập chỉ mục gặp 429 → chờ theo retryDelay rồi thử lại; câu hỏi của khách thì báo lỗi ngay', async () => {
    const limited = () => new Response('{"error":{"code":429,"details":[{"retryDelay":"37s"}]}}', { status: 429 });
    const waits: number[] = [];
    const client = new EmbeddingClient(config('g-key'));
    client.sleepFn = (ms) => { waits.push(ms); return Promise.resolve(); };
    client.fetchFn = fakeFetch([limited(), json({ embeddings: [{ values: [1, 0, 0] }] })], []);
    assert.equal((await client.embed(['a'], 'RETRIEVAL_DOCUMENT')).length, 1);
    assert.deepEqual(waits, [38_000]);

    client.fetchFn = fakeFetch([limited()], []);
    await assert.rejects(client.embed(['a'], 'RETRIEVAL_QUERY'), /429/);
    assert.equal(waits.length, 1);
  });

  it('retryDelayMs: đọc "Ns" (+1s đệm), thiếu thì 60s, tối đa 90s', () => {
    assert.equal(retryDelayMs('"retryDelay": "12.5s"'), 13_500);
    assert.equal(retryDelayMs('quota'), 60_000);
    assert.equal(retryDelayMs('"retryDelay":"600s"'), 90_000);
  });
});
