import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, UnprocessableEntityException } from '@nestjs/common';
import { parseCsv } from '../../../common/utils/csv.util';
import type { RoomsRepository } from '../../rooms/repositories/rooms.repository';
import type { ExhibitAdminResponse } from '../dto/exhibit-response.dto';
import { ExhibitVisibility } from '../entities/exhibit.entity';
import { RevisionState } from '../entities/exhibit-revision.entity';
import { ExhibitTransferService } from '../services/exhibit-transfer.service';
import type { ExhibitsService } from '../services/exhibits.service';

const USER = { id: 'u1' };

function sampleExhibit(roomId: string): ExhibitAdminResponse {
  return {
    id: 'ex-1',
    roomId,
    status: 'draft',
    visibility: ExhibitVisibility.HIDDEN,
    version: 1,
    displayOrder: 1,
    publishedRevisionId: null,
    currentRevisionNo: 1,
    revisionState: RevisionState.DRAFT,
    content: {
      name: { vi: 'Bình gốm' },
      description: { vi: 'Mô tả' },
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      placeholderShape: 'box',
      placeholderColor: '#8b7355',
    },
    hotspotsCount: 0,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
  };
}

describe('ExhibitTransferService — quy tắc biên bổ sung', () => {
  it('export: phòng không còn tồn tại trong DB thì roomSlug để trống; dừng vòng lặp khi trang rỗng dù total > 0', async () => {
    let calls = 0;
    const exhibits = {
      searchAdminExhibits: async () => {
        calls++;
        if (calls === 1) return { items: [sampleExhibit('missing-room')], total: 50, page: 1, pageSize: 100 };
        return { items: [], total: 50, page: 2, pageSize: 100 };
      },
    } as unknown as ExhibitsService;
    const rooms = { findById: async () => null } as unknown as RoomsRepository;
    const service = new ExhibitTransferService(exhibits, rooms);

    const csv = await service.export({}, 'csv');
    const [header, row] = parseCsv(csv);
    const record = Object.fromEntries(header.map((col, i) => [col, row[i]]));
    assert.equal(calls, 2);
    assert.equal(record.roomSlug, '');
  });

  it('import: buffer không hợp lệ → 400; JSON items rỗng / phần tử là mảng / CSV tiêu đề trống → 422', async () => {
    const service = new ExhibitTransferService({} as ExhibitsService, {} as RoomsRepository);

    await assert.rejects(
      service.import({ buffer: 'not-a-buffer' as unknown as Buffer, originalname: 'a.csv' }, true, USER),
      BadRequestException,
    );
    await assert.rejects(
      service.import({ buffer: Buffer.from('{"items":[]}'), originalname: 'a.json' }, true, USER),
      (err: unknown) => err instanceof UnprocessableEntityException && /thiếu dòng tiêu đề/.test(err.message),
    );
    await assert.rejects(
      service.import({ buffer: Buffer.from('[[]]'), originalname: 'a.json' }, true, USER),
      (err: unknown) => err instanceof UnprocessableEntityException && /Phần tử thứ 1/.test(err.message),
    );
    await assert.rejects(
      service.import({ buffer: Buffer.from(',,\n1,2,3'), originalname: 'a.csv' }, true, USER),
      (err: unknown) => err instanceof UnprocessableEntityException && /thiếu dòng tiêu đề/.test(err.message),
    );
  });

  it('import: cache luôn cả kết quả phòng không tồn tại và gộp mảng message của HttpException khi tạo dòng lỗi', async () => {
    let slugLookups = 0;
    const rooms = {
      findBySlug: async (slug: string) => {
        slugLookups++;
        return slug === 'ok-room' ? { id: '11111111-1111-4111-8111-111111111111', isDeleted: false } : null;
      },
    } as unknown as RoomsRepository;
    const exhibits = {
      createExhibitDraft: async () => {
        throw new BadRequestException(['Lỗi 1', 'Lỗi 2']);
      },
    } as unknown as ExhibitsService;
    const service = new ExhibitTransferService(exhibits, rooms);

    const csv = [
      'roomSlug,name_vi',
      'ghost-room,A',
      'ghost-room,B',
      'ghost-room,C',
      'ok-room,D',
    ].join('\n');

    const result = await service.import({ buffer: Buffer.from(csv), originalname: 'test.csv' }, false, USER);
    assert.equal(slugLookups, 2, 'ghost-room chỉ tra DB đúng 1 lần nhờ cache null');
    assert.equal(result.failed, 4);
    assert.equal(result.rows[3].errors[0].message, 'Lỗi 1; Lỗi 2');
  });
});
