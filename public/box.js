// The typed box: take what is in it and clear it in the same step. Clearing before the send is what stops a
// message typed straight after another from being appended to the old text.
function takeAndClear(el) {
  const v = String((el && el.value) || '');
  if (el) el.value = '';
  return v;
}
if (typeof module !== 'undefined' && module.exports) module.exports = { takeAndClear };
