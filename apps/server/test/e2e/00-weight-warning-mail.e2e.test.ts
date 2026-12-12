import { describe, expect, it } from 'vitest';

import { weightWarningMail } from '../../src/api/adapters/scale_data.adapter.js';

describe('weight warning mail', () => {
  const warning = (previousWeight: number, currentWeight: number | null) => ({
    scaleName: 'beelogger2',
    previousWeight,
    currentWeight,
    recipients: [],
  });

  it('rounds a weight loss and shows the previous and current weight', () => {
    expect(weightWarningMail(warning(34.63, 28.62))).toEqual({
      subject: 'weight_warning',
      key: 'beelogger2: -6.01 (34.63 → 28.62)',
    });
  });

  it('shows a plus sign for a weight gain', () => {
    expect(weightWarningMail(warning(20, 27.5))).toEqual({
      subject: 'weight_warning',
      key: 'beelogger2: +7.50 (20.00 → 27.50)',
    });
  });

  it('shows the last weight when the weight is missing', () => {
    expect(weightWarningMail(warning(34.63, null))).toEqual({
      subject: 'weight_missing',
      key: 'beelogger2: 34.63',
    });
  });
});
