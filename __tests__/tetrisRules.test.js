import { canMove, createBoard, createPiece, merge, rotate } from '../components/apps/tetris';
import { PieceGenerator } from '../games/tetris/logic';

test('each seven-bag contains all pieces once over multiple bags', () => {
  const generator = new PieceGenerator();
  for (let i = 0; i < 12; i++) {
    expect(Array.from({ length: 7 }, () => generator.next()).sort()).toEqual(['I', 'J', 'L', 'O', 'S', 'T', 'Z']);
  }
});

test.each(['I', 'J', 'L', 'O', 'S', 'T', 'Z'])('%s rotates around the same center without losing blocks', (type) => {
  const piece = createPiece(type);
  const size = piece.shape.length;
  let matrix = piece.shape;
  for (let i = 0; i < 4; i++) {
    matrix = rotate(matrix);
    expect(matrix.length).toBe(size);
    expect(matrix.flat().filter(Boolean)).toHaveLength(4);
  }
  expect(matrix).toEqual(piece.shape);
});

test('lock above the board and blocked spawns end play instead of overwriting cells', () => {
  const board = createBoard();
  const square = createPiece('O').shape;
  expect(canMove(board, square, 2, -1)).toBe(true);
  expect(merge(board, square, 2, -1, 'O')).toBeNull();
  board[0][2] = 'J';
  expect(merge(board, square, 2, 0, 'O')).toBeNull();
  expect(board[0][2]).toBe('J');
  expect(canMove(board, square, 9, 4)).toBe(false);
  expect(canMove(board, square, -1, 4)).toBe(false);
  expect(canMove(board, square, 4, 19)).toBe(false);
  expect(canMove(board, square, 8, 18)).toBe(true);
});

test('locking copies rows and fills exactly the four occupied cells', () => {
  const board = createBoard();
  const locked = merge(board, createPiece('O').shape, 3, 18, 'O');
  expect(locked.flat().filter(Boolean)).toEqual(['O','O','O','O']);
  expect(board.flat().some(Boolean)).toBe(false);
});
