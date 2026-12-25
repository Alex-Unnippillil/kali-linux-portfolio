import { generatePuzzle } from "../components/apps/word-search";
import seedrandom from "seedrandom";

describe("word search generator", () => {
  test("backwards placement keeps the entire word on the board", () => {
    const draws = [0.99, 0, 0];
    const { placements, grid } = generatePuzzle(5, ["HELLO"], () => draws.shift() ?? 0, "ABC", false);
    expect(placements.HELLO).toEqual({ row: 4, col: 0, dx: 0, dy: -1 });
    expect(grid.map(row => row[0]).join("")).toBe("OLLEH");
  });

  test("all listed words are traceable, unique and in bounds across seeds", () => {
    for (let i = 0; i < 48; i++) {
      const words = ["ALPHA", "BETA", "OMEGA", "ALPHA", "IMPOSSIBLYLONG", ""];
      const puzzle = generatePuzzle(5, words, seedrandom(String(i)), "ABCDEFGHIJKLMNOPQRSTUVWXYZ");
      expect(puzzle.words).toEqual(Object.keys(puzzle.placements));
      expect(puzzle.words.length).toBeGreaterThan(0);
      for (const word of puzzle.words) {
        const { row, col, dx, dy } = puzzle.placements[word];
        expect(Array.from(word, (_, n) => puzzle.grid[row + n * dy][col + n * dx]).join("")).toBe(word);
      }
    }
  });

  test("omits diagonal placements when disabled", () => {
    const rng = () => 0.5;
    const { placements } = generatePuzzle(5, ["CAT"], rng, "ABC", false);
    const { dx, dy } = placements.CAT;
    expect(Math.abs(dx) + Math.abs(dy)).toBe(1);
  });

  test("includes diagonal placements when enabled", () => {
    const rng = () => 0.5;
    const { placements } = generatePuzzle(5, ["DOG"], rng, "ABC", true);
    const { dx, dy } = placements.DOG;
    expect(Math.abs(dx)).toBe(Math.abs(dy));
    expect(dx !== 0 && dy !== 0).toBe(true);
  });
});
