"use strict";

const outputLimit = 64 * 1024;

function captureOutput() {
  const stdout = [];
  const stderr = [];
  let units = 0;
  let overflow = false;
  function append(parts, value) {
    const room = outputLimit - units;
    if (value.length > room) {
      parts.push(value.slice(0, room));
      units = outputLimit;
      overflow = true;
      throw new Error("출력 한도를 초과했습니다.");
    }
    parts.push(value);
    units += value.length;
  }
  return {
    stdout: value => append(stdout, value),
    stderr: value => append(stderr, value),
    finish(status) {return {status: overflow ? "output" : status, stdout: stdout.join(""), stderr: stderr.join("")};}
  };
}
