export type PromptType =
  | 'champion_year'
  | 'constructor_year'
  | 'multi_title_driver'
  | 'team_2026_driver'
  | 'standings_2026_top10'
  | 'circuit_host_2026'
  | 'rule_2027_number'
  | 'race_winner_2026'
  | 'pole_2026'
  | 'sprint_winner_2026'
  | 'sprint_pole_2026'
  | 'podium_2026'
  | 'constructor_champions';

// 1 = common (1 point), 2 = uncommon (2 points), 3 = rare (3 points)
export type Tier = 1 | 2 | 3;

export interface Answer {
  key: string;
  label: string;
  aliases: string[];
  tier: Tier;
}

export interface Prompt {
  id: string;
  type: PromptType;
  text: string;
  single: boolean; // true: one answer closes the prompt
  source: string;
  answers: Answer[];
}
