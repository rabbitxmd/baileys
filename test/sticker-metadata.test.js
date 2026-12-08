import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildStickerExif, embedWebpExif, extractStickerMetadata } from '../src/Utils/sticker-metadata.js';

/** A minimal still WebP: a 1x1 VP8L image with no extended header */
const simpleWebp = () => {
    const payload = Buffer.from([0x2f, 0, 0, 0, 0]);
    const chunk = Buffer.concat([Buffer.from('VP8L'), Buffer.from([payload.length, 0, 0, 0]), payload, Buffer.alloc(1)]);
    const header = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]);
    header.writeUInt32LE(4 + chunk.length, 4);
    return Buffer.concat([header, chunk]);
};

test('embeds pack metadata into a still WebP and reads it back', () => {
    const exif = buildStickerExif({ pack: 'My Pack', author: 'Me', id: 'abc', categories: ['😂'], androidAppStoreLink: 'https://play' });
    const webp = embedWebpExif(simpleWebp(), exif);
    assert.equal(webp.toString('latin1', 0, 4), 'RIFF');
    assert.equal(webp.toString('latin1', 8, 12), 'WEBP');
    assert.equal(webp.readUInt32LE(4), webp.length - 8);
    assert.equal(webp.toString('latin1', 12, 16), 'VP8X');
    assert.equal(webp[20] & 0x08, 0x08, 'EXIF flag set');
    assert.equal(webp.readUIntLE(24, 3), 0, 'canvas width - 1');
    assert.deepEqual(extractStickerMetadata(webp), {
        'sticker-pack-id': 'abc',
        'sticker-pack-name': 'My Pack',
        'sticker-pack-publisher': 'Me',
        'android-app-store-link': 'https://play',
        emojis: ['😂']
    });
});

test('re-embedding replaces the old EXIF chunk instead of adding a second one', () => {
    const once = embedWebpExif(simpleWebp(), buildStickerExif({ pack: 'First' }));
    const twice = embedWebpExif(once, buildStickerExif({ pack: 'Second' }));
    assert.equal(twice.toString('latin1').split('EXIF').length - 1, 1);
    assert.equal(extractStickerMetadata(twice)['sticker-pack-name'], 'Second');
    assert.equal(twice.readUInt32LE(4), twice.length - 8);
});

test('returns undefined when a WebP has no metadata, and rejects non-WebP input', () => {
    assert.equal(extractStickerMetadata(simpleWebp()), undefined);
    assert.throws(() => embedWebpExif(Buffer.from('not a webp file at all'), buildStickerExif()), /Not a WebP/);
});
