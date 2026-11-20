/**
 * Real Paris-CDG geometry for the Mock provider, extracted from OpenStreetMap
 * (© OpenStreetMap contributors, ODbL) on 2026-11-20: stand R01, the
 * taxi route "TAXI VIA N B Q Q5 HOLD SHORT 27L", the holding point, the line-up on Q5 and
 * runway 09R/27L. Extracted once from real data and kept as a fixture: edit it only to replace
 * it with a fresh extract.
 */
import type { GeoPoint } from '@remote-cockpit/domain';

export interface MockLeg {
  readonly name: string | null;
  readonly points: readonly GeoPoint[];
}

export const LFPG_MOCK_DEPARTURE = {
  clearance: 'TAXI VIA N B Q Q5 HOLD SHORT 27L',
  stand: {
    name: 'R01',
    position: {
      lat: 49.0176704,
      lon: 2.5486316,
    },
  },
  taxi: [
    {
      name: 'N',
      points: [
        {
          lat: 49.0176704,
          lon: 2.5486316,
        },
        {
          lat: 49.0180537,
          lon: 2.5485883,
        },
        {
          lat: 49.0184629,
          lon: 2.5485462,
        },
      ],
    },
    {
      name: 'B',
      points: [
        {
          lat: 49.0184629,
          lon: 2.5485462,
        },
        {
          lat: 49.0185021,
          lon: 2.5491848,
        },
        {
          lat: 49.0185123,
          lon: 2.5494354,
        },
        {
          lat: 49.0185306,
          lon: 2.5497227,
        },
        {
          lat: 49.0185699,
          lon: 2.550435,
        },
        {
          lat: 49.0185775,
          lon: 2.5504932,
        },
        {
          lat: 49.0186135,
          lon: 2.5512048,
        },
        {
          lat: 49.0186573,
          lon: 2.5519989,
        },
        {
          lat: 49.0186615,
          lon: 2.5521076,
        },
        {
          lat: 49.0187685,
          lon: 2.5540989,
        },
        {
          lat: 49.0188304,
          lon: 2.5552893,
        },
        {
          lat: 49.0188571,
          lon: 2.5557813,
        },
        {
          lat: 49.018884,
          lon: 2.5562774,
        },
        {
          lat: 49.0189391,
          lon: 2.5572912,
        },
        {
          lat: 49.0189775,
          lon: 2.5579981,
        },
        {
          lat: 49.0189841,
          lon: 2.5581608,
        },
        {
          lat: 49.0189847,
          lon: 2.5581712,
        },
        {
          lat: 49.0189889,
          lon: 2.5582515,
        },
        {
          lat: 49.0190545,
          lon: 2.5594885,
        },
        {
          lat: 49.0190564,
          lon: 2.5595254,
        },
        {
          lat: 49.0190767,
          lon: 2.5599155,
        },
        {
          lat: 49.0190954,
          lon: 2.5602444,
        },
        {
          lat: 49.0190975,
          lon: 2.5602811,
        },
        {
          lat: 49.0191292,
          lon: 2.5608994,
        },
        {
          lat: 49.0191545,
          lon: 2.5613565,
        },
        {
          lat: 49.0191644,
          lon: 2.5615364,
        },
        {
          lat: 49.019166,
          lon: 2.5615679,
        },
        {
          lat: 49.0191714,
          lon: 2.5616732,
        },
        {
          lat: 49.0191895,
          lon: 2.5620107,
        },
        {
          lat: 49.0191919,
          lon: 2.5620547,
        },
      ],
    },
    {
      name: null,
      points: [
        {
          lat: 49.0191919,
          lon: 2.5620547,
        },
        {
          lat: 49.0192321,
          lon: 2.5622995,
        },
        {
          lat: 49.0192963,
          lon: 2.5625221,
        },
        {
          lat: 49.0193805,
          lon: 2.5627167,
        },
        {
          lat: 49.0195115,
          lon: 2.5629128,
        },
        {
          lat: 49.0196709,
          lon: 2.5630775,
        },
        {
          lat: 49.0198099,
          lon: 2.5631605,
        },
        {
          lat: 49.0198947,
          lon: 2.5632287,
        },
        {
          lat: 49.0199731,
          lon: 2.563329,
        },
        {
          lat: 49.0200659,
          lon: 2.5634756,
        },
        {
          lat: 49.0201345,
          lon: 2.56365,
        },
        {
          lat: 49.0201741,
          lon: 2.5637988,
        },
        {
          lat: 49.0201978,
          lon: 2.5640161,
        },
        {
          lat: 49.0202031,
          lon: 2.5641851,
        },
      ],
    },
    {
      name: 'Q',
      points: [
        {
          lat: 49.0202031,
          lon: 2.5641851,
        },
        {
          lat: 49.0202691,
          lon: 2.565393,
        },
        {
          lat: 49.0203183,
          lon: 2.5662933,
        },
      ],
    },
    {
      name: 'Q5',
      points: [
        {
          lat: 49.0203183,
          lon: 2.5662933,
        },
        {
          lat: 49.0209058,
          lon: 2.5662155,
        },
        {
          lat: 49.021787,
          lon: 2.5661069,
        },
      ],
    },
  ],
  lineUp: [
    {
      name: 'Q5',
      points: [
        {
          lat: 49.021787,
          lon: 2.5661069,
        },
        {
          lat: 49.0226454,
          lon: 2.5660023,
        },
        {
          lat: 49.0228617,
          lon: 2.565966,
        },
        {
          lat: 49.0229831,
          lon: 2.5659164,
        },
        {
          lat: 49.0231071,
          lon: 2.5658145,
        },
        {
          lat: 49.0232425,
          lon: 2.5656294,
        },
        {
          lat: 49.0233344,
          lon: 2.5654198,
        },
        {
          lat: 49.0233929,
          lon: 2.56516,
        },
        {
          lat: 49.023404,
          lon: 2.5649409,
        },
      ],
    },
  ],
  holdingPoint: {
    name: null,
    position: {
      lat: 49.021787,
      lon: 2.5661069,
    },
  },
  runway: {
    ref: '09R/27L',
    widthM: 45,
    centerline: [
      {
        lat: 49.0206191,
        lon: 2.5130694,
      },
      {
        lat: 49.0207054,
        lon: 2.5147308,
      },
      {
        lat: 49.0207109,
        lon: 2.5148156,
      },
      {
        lat: 49.0208509,
        lon: 2.5174136,
      },
      {
        lat: 49.0210929,
        lon: 2.521874,
      },
      {
        lat: 49.0210984,
        lon: 2.5220343,
      },
      {
        lat: 49.0211661,
        lon: 2.5232615,
      },
      {
        lat: 49.0212205,
        lon: 2.5243359,
      },
      {
        lat: 49.0213728,
        lon: 2.5271274,
      },
      {
        lat: 49.021424,
        lon: 2.5280971,
      },
      {
        lat: 49.0214471,
        lon: 2.5286204,
      },
      {
        lat: 49.0215339,
        lon: 2.5300919,
      },
      {
        lat: 49.0215805,
        lon: 2.5309572,
      },
      {
        lat: 49.0216028,
        lon: 2.531391,
      },
      {
        lat: 49.0218341,
        lon: 2.5356893,
      },
      {
        lat: 49.0219076,
        lon: 2.5369915,
      },
      {
        lat: 49.0219391,
        lon: 2.537627,
      },
      {
        lat: 49.0222585,
        lon: 2.5435727,
      },
      {
        lat: 49.0224092,
        lon: 2.5463804,
      },
      {
        lat: 49.0226898,
        lon: 2.5516206,
      },
      {
        lat: 49.0228771,
        lon: 2.5552101,
      },
      {
        lat: 49.0229336,
        lon: 2.5562647,
      },
      {
        lat: 49.0230667,
        lon: 2.5586111,
      },
      {
        lat: 49.0230674,
        lon: 2.5586243,
      },
      {
        lat: 49.0231208,
        lon: 2.5596595,
      },
      {
        lat: 49.0231561,
        lon: 2.5602676,
      },
      {
        lat: 49.0231601,
        lon: 2.5603461,
      },
      {
        lat: 49.0232289,
        lon: 2.5617104,
      },
      {
        lat: 49.0232529,
        lon: 2.5621072,
      },
      {
        lat: 49.023404,
        lon: 2.5649409,
      },
      {
        lat: 49.0236208,
        lon: 2.5690077,
      },
      {
        lat: 49.0236896,
        lon: 2.5702633,
      },
    ],
    takeoff: {
      designator: '27L',
      headingTrue: 265.34,
      aligned: {
        lat: 49.0233602,
        lon: 2.5641208,
      },
      rollEnd: {
        lat: 49.0214556,
        lon: 2.5285826,
      },
    },
  },
  groundLoopStart: [
    {
      lat: 49.0195115,
      lon: 2.5629128,
    },
    {
      lat: 49.0196709,
      lon: 2.5630775,
    },
    {
      lat: 49.0198099,
      lon: 2.5631605,
    },
    {
      lat: 49.0198947,
      lon: 2.5632287,
    },
    {
      lat: 49.0199731,
      lon: 2.563329,
    },
    {
      lat: 49.0200659,
      lon: 2.5634756,
    },
    {
      lat: 49.0201345,
      lon: 2.56365,
    },
    {
      lat: 49.0201741,
      lon: 2.5637988,
    },
    {
      lat: 49.0201978,
      lon: 2.5640161,
    },
    {
      lat: 49.0202031,
      lon: 2.5641851,
    },
    {
      lat: 49.0202691,
      lon: 2.565393,
    },
    {
      lat: 49.0203183,
      lon: 2.5662933,
    },
    {
      lat: 49.0209058,
      lon: 2.5662155,
    },
    {
      lat: 49.021787,
      lon: 2.5661069,
    },
  ],
  groundClearance: 'TAXI VIA Q Q5 HOLD SHORT 27L',
} as const satisfies {
  readonly clearance: string;
  readonly stand: { readonly name: string | null; readonly position: GeoPoint };
  readonly taxi: readonly MockLeg[];
  readonly lineUp: readonly MockLeg[];
  readonly holdingPoint: { readonly name: string | null; readonly position: GeoPoint };
  readonly runway: {
    readonly ref: string;
    readonly widthM: number;
    readonly centerline: readonly GeoPoint[];
    readonly takeoff: {
      readonly designator: string;
      readonly headingTrue: number;
      readonly aligned: GeoPoint;
      readonly rollEnd: GeoPoint;
    };
  };
  readonly groundLoopStart: readonly GeoPoint[];
  readonly groundClearance: string;
};
