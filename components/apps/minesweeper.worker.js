import { computeReveal } from '../../games/minesweeper/logic';

self.onmessage = ({ data }) => {
  const { id, board, cells } = data;
  self.postMessage({ id, ...computeReveal(board, cells) });
};
