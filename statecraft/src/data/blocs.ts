/** International organizations and alliances as of January 2026. */
export interface BlocDef {
  id: string;
  name: string;
  short: string;
  /** Members defend each other when attacked. */
  defensive: boolean;
  /** Members trade more freely with each other (growth bonus). */
  trade: boolean;
  /** Regions a new member must come from (empty = anyone). */
  regions: string[];
  /** Government types allowed to join (empty = any). */
  govs: string[];
  /** Average relation with members needed to be accepted. */
  joinRelation: number;
  members: string[];
  color: string;
  about: string;
}

const m = (s: string) => s.trim().split(/\s+/);

export const BLOC_DEFS: BlocDef[] = [
  {
    id: 'nato', name: 'North Atlantic Treaty Organization', short: 'NATO', defensive: true, trade: false,
    regions: ['NA', 'WE', 'EE'], govs: ['D', 'H'], joinRelation: 45, color: '#2f5fd0',
    about: 'Mutual defense: an attack on one member is an attack on all.',
    members: m('USA CAN GBR FRA DEU ITA ESP PRT NLD BEL LUX DNK NOR ISL POL CZE SVK HUN ROU BGR GRC TUR HRV SVN ALB MNE MKD EST LVA LTU FIN SWE'),
  },
  {
    id: 'eu', name: 'European Union', short: 'EU', defensive: false, trade: true,
    regions: ['WE', 'EE'], govs: ['D'], joinRelation: 50, color: '#f2c12e',
    about: 'Single market and customs union. Strong trade bonus between members.',
    members: m('AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE'),
  },
  {
    id: 'csto', name: 'Collective Security Treaty Organization', short: 'CSTO', defensive: true, trade: false,
    regions: ['EE', 'CAS'], govs: [], joinRelation: 40, color: '#b23a48',
    about: 'Russia-led mutual defense pact of post-Soviet states.',
    members: m('RUS BLR KAZ KGZ TJK'),
  },
  {
    id: 'aes', name: 'Alliance of Sahel States', short: 'AES', defensive: true, trade: true,
    regions: ['SSA'], govs: ['A', 'H'], joinRelation: 40, color: '#c77d2e',
    about: 'Mutual defense confederation of Sahel military governments.',
    members: m('MLI BFA NER'),
  },
  {
    id: 'brics', name: 'BRICS', short: 'BRICS', defensive: false, trade: true,
    regions: [], govs: [], joinRelation: 25, color: '#8a5cc2',
    about: 'Bloc of large emerging economies. Modest trade bonus.',
    members: m('BRA RUS IND CHN ZAF EGY ETH IRN ARE IDN'),
  },
  {
    id: 'sco', name: 'Shanghai Cooperation Organisation', short: 'SCO', defensive: false, trade: true,
    regions: ['EE', 'CAS', 'SAS', 'EAS', 'ME'], govs: [], joinRelation: 25, color: '#2a9d8f',
    about: 'Eurasian security and economic forum.',
    members: m('CHN RUS IND PAK KAZ KGZ TJK UZB IRN BLR'),
  },
  {
    id: 'asean', name: 'Association of Southeast Asian Nations', short: 'ASEAN', defensive: false, trade: true,
    regions: ['SEA'], govs: [], joinRelation: 20, color: '#e76f51',
    about: 'Southeast Asian free-trade and cooperation bloc.',
    members: m('IDN MYS PHL SGP THA VNM LAO KHM MMR BRN TLS'),
  },
  {
    id: 'gcc', name: 'Gulf Cooperation Council', short: 'GCC', defensive: true, trade: true,
    regions: ['ME'], govs: ['M'], joinRelation: 50, color: '#3a7d44',
    about: 'Gulf monarchies with a joint defense force and common market.',
    members: m('SAU ARE QAT KWT OMN BHR'),
  },
  {
    id: 'arab', name: 'Arab League', short: 'Arab League', defensive: false, trade: true,
    regions: ['ME', 'NAF', 'SSA'], govs: [], joinRelation: 20, color: '#6b8f3c',
    about: 'Regional organization of Arab states.',
    members: m('DZA BHR COM DJI EGY IRQ JOR KWT LBN LBY MRT MAR OMN PSE QAT SAU SOM SDN SYR TUN ARE YEM'),
  },
  {
    id: 'au', name: 'African Union', short: 'AU', defensive: false, trade: true,
    regions: ['SSA', 'NAF'], govs: [], joinRelation: 10, color: '#d4a017',
    about: 'Continental union of African states with the African free-trade area.',
    members: m('DZA AGO BEN BWA BDI CPV CMR CAF TCD COM COG COD DJI EGY GNQ ERI SWZ ETH GAB GMB GHA GNB CIV KEN LSO LBR LBY MDG MWI MRT MUS MAR MOZ NAM NGA RWA STP SEN SYC SLE SOM ZAF SSD TZA TGO TUN UGA ZMB ZWE'),
  },
  {
    id: 'mercosur', name: 'Mercosur', short: 'Mercosur', defensive: false, trade: true,
    regions: ['SA'], govs: ['D', 'H'], joinRelation: 30, color: '#1f8a70',
    about: 'South American customs union.',
    members: m('ARG BRA PRY URY BOL'),
  },
  {
    id: 'usmca', name: 'USMCA', short: 'USMCA', defensive: false, trade: true,
    regions: ['NA'], govs: [], joinRelation: 30, color: '#4a6fa5',
    about: 'North American free-trade agreement.',
    members: m('USA CAN MEX'),
  },
];

/**
 * Bilateral mutual-defense treaties outside the big blocs.
 */
export const DEFENSE_PACTS: [string, string][] = [
  ['USA', 'JPN'], ['USA', 'KOR'], ['USA', 'PHL'], ['USA', 'AUS'], ['AUS', 'NZL'],
  ['CHN', 'PRK'], ['RUS', 'PRK'], ['SAU', 'PAK'], ['TUR', 'AZE'], ['RUS', 'BLR'],
];

/** Starting relations that differ from what blocs alone would give (-100..100). */
export const RELATIONS: [string, string, number][] = [
  ['USA', 'RUS', -60], ['USA', 'CHN', -35], ['USA', 'IRN', -85], ['USA', 'PRK', -85], ['USA', 'CUB', -55],
  ['USA', 'VEN', -75], ['USA', 'ISR', 75], ['USA', 'GBR', 80], ['USA', 'CAN', 45], ['USA', 'MEX', 30],
  ['USA', 'JPN', 70], ['USA', 'KOR', 65], ['USA', 'TWN', 60], ['USA', 'UKR', 35], ['USA', 'IND', 30],
  ['USA', 'SAU', 55], ['USA', 'PHL', 60], ['USA', 'AUS', 75], ['USA', 'ARE', 50], ['USA', 'QAT', 45],
  ['USA', 'ARG', 60], ['USA', 'BRA', 0], ['USA', 'COL', 0], ['USA', 'SYR', 10], ['USA', 'ZAF', -15],
  ['RUS', 'UKR', -100], ['RUS', 'CHN', 65], ['RUS', 'PRK', 70], ['RUS', 'IRN', 55], ['RUS', 'BLR', 90],
  ['RUS', 'IND', 45], ['RUS', 'POL', -75], ['RUS', 'LTU', -70], ['RUS', 'LVA', -70], ['RUS', 'EST', -70],
  ['RUS', 'FIN', -60], ['RUS', 'GBR', -65], ['RUS', 'GEO', -35], ['RUS', 'SRB', 45], ['RUS', 'HUN', 15],
  ['RUS', 'MDA', -45], ['RUS', 'TUR', 20], ['RUS', 'VEN', 50], ['RUS', 'CUB', 50], ['RUS', 'NIC', 45],
  ['RUS', 'MLI', 45], ['RUS', 'BFA', 45], ['RUS', 'NER', 40], ['RUS', 'CAF', 50], ['RUS', 'SYR', -10],
  ['RUS', 'DEU', -55], ['RUS', 'FRA', -55], ['RUS', 'SWE', -55], ['RUS', 'DNK', -50], ['RUS', 'CZE', -50],
  ['CHN', 'TWN', -80], ['CHN', 'JPN', -35], ['CHN', 'IND', -20], ['CHN', 'PHL', -45], ['CHN', 'VNM', -5],
  ['CHN', 'PAK', 80], ['CHN', 'PRK', 55], ['CHN', 'KHM', 60], ['CHN', 'LAO', 55], ['CHN', 'AUS', -5],
  ['CHN', 'BRA', 40], ['CHN', 'IRN', 40], ['CHN', 'KOR', 0], ['CHN', 'MMR', 35], ['CHN', 'SRB', 45],
  ['CHN', 'LTU', -40], ['CHN', 'GBR', -10], ['CHN', 'DEU', 10], ['CHN', 'SAU', 35], ['CHN', 'ZAF', 40],
  ['IND', 'PAK', -85], ['IND', 'BGD', -10], ['IND', 'NPL', 25], ['IND', 'FRA', 50], ['IND', 'ISR', 45],
  ['IND', 'JPN', 50], ['IND', 'BTN', 70], ['IND', 'LKA', 30], ['IND', 'MDV', 10], ['IND', 'AFG', 10],
  ['ISR', 'IRN', -95], ['ISR', 'PSE', -90], ['ISR', 'LBN', -70], ['ISR', 'SYR', -45], ['ISR', 'YEM', -85],
  ['ISR', 'EGY', 5], ['ISR', 'JOR', 0], ['ISR', 'ARE', 20], ['ISR', 'TUR', -55], ['ISR', 'QAT', -30],
  ['ISR', 'IRQ', -50], ['ISR', 'DEU', 50], ['ISR', 'ZAF', -50], ['ISR', 'ESP', -30], ['ISR', 'IRL', -35],
  ['IRN', 'SAU', -15], ['IRN', 'ARE', -10], ['IRN', 'IRQ', 40], ['IRN', 'SYR', -35], ['IRN', 'YEM', 40],
  ['IRN', 'GBR', -55], ['IRN', 'FRA', -45], ['IRN', 'DEU', -45], ['IRN', 'AZE', -20], ['IRN', 'VEN', 45],
  ['KOR', 'PRK', -90], ['JPN', 'PRK', -80], ['JPN', 'KOR', 25], ['JPN', 'TWN', 40], ['JPN', 'AUS', 55],
  ['ARM', 'AZE', -30], ['ARM', 'TUR', -35], ['GRC', 'TUR', -20], ['CYP', 'TUR', -60], ['SRB', 'XKX', -70],
  ['MAR', 'DZA', -60], ['ETH', 'ERI', -50], ['EGY', 'ETH', -40], ['VEN', 'GUY', -55], ['CUB', 'VEN', 60],
  ['NIC', 'VEN', 50], ['POL', 'UKR', 40], ['HUN', 'UKR', -15], ['BLR', 'POL', -60], ['BLR', 'LTU', -55],
  ['BLR', 'UKR', -60], ['SAU', 'ARE', 55], ['SAU', 'QAT', 30], ['PAK', 'AFG', -55], ['AFG', 'IRN', -10],
  ['TUR', 'SYR', 45], ['RWA', 'COD', -60], ['SDN', 'ARE', -40], ['SSD', 'SDN', -25], ['SOM', 'ETH', -20],
  ['GBR', 'UKR', 55], ['DEU', 'UKR', 50], ['FRA', 'UKR', 45], ['POL', 'LTU', 60], ['FIN', 'SWE', 75],
  ['NOR', 'SWE', 70], ['DEU', 'FRA', 70], ['GBR', 'IRL', 40], ['AUS', 'NZL', 80], ['CAN', 'GBR', 65],
  ['MDA', 'ROU', 70], ['TWN', 'PHL', 25], ['VNM', 'PHL', 20], ['THA', 'KHM', -40], ['IDN', 'AUS', 30],
  ['MEX', 'CUB', 30], ['COL', 'VEN', -15], ['ARG', 'GBR', -15], ['ARG', 'VEN', -40], ['BOL', 'VEN', 0],
  ['KAZ', 'RUS', 50], ['UZB', 'RUS', 35], ['GEO', 'UKR', 20], ['MNG', 'CHN', 20], ['MNG', 'RUS', 25],
  ['UKR', 'PRK', -60], ['UKR', 'IRN', -50], ['LTU', 'UKR', 60], ['EST', 'UKR', 60], ['LVA', 'UKR', 60],
];

/** Wars in progress on 1 January 2026: attacker, defender, starting war score for the attacker. */
export const STARTING_WARS: { attacker: string; defender: string; score: number; months: number }[] = [
  { attacker: 'RUS', defender: 'UKR', score: 12, months: 46 },
];
