import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SEARCH_FOLD_FROM, SEARCH_FOLD_TO, foldSearchText } from '../utils/search-fold';

describe('foldSearchText (issue #391)', () => {
  it('bỏ hết dấu tiếng Việt, cả chữ hoa, và đ → d', () => {
    assert.equal(foldSearchText('Thạp đồng Đông Sơn'), 'thap dong dong son');
    assert.equal(foldSearchText('ÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴ ÈÉẸẺẼÊỀẾỆỂỄ ÌÍỊỈĨ ÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠ ÙÚỤỦŨƯỪỨỰỬỮ ỲÝỴỶỸ Đ'),
      'aaaaaaaaaaaaaaaaa eeeeeeeeeee iiiii ooooooooooooooooo uuuuuuuuuuu yyyyy d');
  });

  it('chữ tổ hợp (NFD, vd gõ bằng bảng mã Unicode tổ hợp) cũng được gập', () => {
    assert.equal(foldSearchText('Thạp đồng'.normalize('NFD')), 'thap dong');
  });

  it('không đụng chữ Hàn, Nhật, Trung (giữ dakuten của tiếng Nhật)', () => {
    assert.equal(foldSearchText('꽃병 ガラス 花瓶'), '꽃병 ガラス 花瓶');
  });

  it('bảng cho translate(): cùng độ dài, mỗi vị trí một ký tự, không trùng', () => {
    const from = [...SEARCH_FOLD_FROM];
    assert.equal(from.length, [...SEARCH_FOLD_TO].length);
    assert.equal(new Set(from).size, from.length);
    assert.ok(!/['\\]/.test(SEARCH_FOLD_FROM + SEARCH_FOLD_TO), 'không được có dấu nháy hay gạch chéo (nằm trong chuỗi SQL)');
  });
});
