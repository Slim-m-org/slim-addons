// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// A yes or no question over the start screen or the pause menu; Escape and a tap outside both mean no.

/**
 * @param {{ root: any, text: any, yes: any, no: any }} els
 */
export function createAsk({ root, text, yes, no }) {
  /** @type {null | ((answer: boolean) => void)} */
  let answer = null;

  return {
    get open() {
      return answer !== null;
    },
    /** Resolves true for the first button, false for the second or when cancelled. The second button has the focus. */
    confirm(question, yesLabel, noLabel) {
      answer?.(false);
      text.textContent = question;
      yes.textContent = yesLabel;
      no.textContent = noLabel;
      root.hidden = false;
      no.focus();
      return new Promise((resolve) => {
        answer = (value) => {
          answer = null;
          root.hidden = true;
          yes.onclick = null;
          no.onclick = null;
          resolve(value);
        };
        yes.onclick = () => answer?.(true);
        no.onclick = () => answer?.(false);
      });
    },
    /** Answers no when a question is up; true when there was one. */
    cancel() {
      if (!answer) return false;
      answer(false);
      return true;
    },
  };
}
