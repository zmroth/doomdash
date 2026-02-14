import { HIGH_SCORE_KEY, MAX_HIGH_SCORES, type HighScoreEntry } from '../config.ts';

export class HighScoreSystem {
  private scores: HighScoreEntry[] = [];

  constructor() {
    this.loadScores();
  }

  private loadScores(): void {
    try {
      const saved = localStorage.getItem(HIGH_SCORE_KEY);
      if (saved) {
        this.scores = JSON.parse(saved);
      }
    } catch {
      this.scores = [];
    }
  }

  private saveScores(): void {
    try {
      localStorage.setItem(HIGH_SCORE_KEY, JSON.stringify(this.scores));
    } catch {
      // localStorage not available
    }
  }

  addScore(name: string, score: number, deliveries: number): { rank: number; isNewHigh: boolean } {
    const entry: HighScoreEntry = {
      name: name.slice(0, 12), // Limit name length
      score,
      date: new Date().toLocaleDateString(),
      deliveries,
    };

    // Find insertion point
    let rank = this.scores.length;
    for (let i = 0; i < this.scores.length; i++) {
      if (score > this.scores[i].score) {
        rank = i;
        break;
      }
    }

    const isNewHigh = rank < MAX_HIGH_SCORES;

    if (isNewHigh) {
      this.scores.splice(rank, 0, entry);
      this.scores = this.scores.slice(0, MAX_HIGH_SCORES);
      this.saveScores();
    }

    return { rank, isNewHigh };
  }

  getScores(): HighScoreEntry[] {
    return [...this.scores];
  }

  isHighScore(score: number): boolean {
    if (this.scores.length < MAX_HIGH_SCORES) return true;
    return score > this.scores[this.scores.length - 1].score;
  }

  getBestScore(): number {
    return this.scores.length > 0 ? this.scores[0].score : 0;
  }

  clearScores(): void {
    this.scores = [];
    this.saveScores();
  }
}
