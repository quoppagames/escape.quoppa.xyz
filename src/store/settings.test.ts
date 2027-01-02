import { describe, expect, it } from 'vitest';
import { readChoices } from './useSettings';

describe('saved settings', () => {
  it('keeps what was chosen', () => expect(readChoices('{"moving":false,"captionsLeave":true}')).toEqual({ moving: false, captionsLeave: true }));
  it('leaves out what was never chosen, so that it follows the default', () => expect(readChoices('{"captionsLeave":false}')).toEqual({ captionsLeave: false }));
  it('ignores anything damaged', () => { for (const raw of [null, '', '{', 'null', '3', '"x"', '[]', '{"moving":"no","captionsLeave":1}']) expect(readChoices(raw)).toEqual({}); });
});
