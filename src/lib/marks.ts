// What a course comes to from its marks and what each counts for, and what is needed in the rest to end where one wants.
export type Mark = { id: number; name: string; got: string; counts: string }
export type Course = { id: number; name: string; aim: string; marks: Mark[] }
// "17/20", "85", "85%", "12,5/20": as a share of the whole.
export function shareOf(text: string): number | null {
  const plain = text.trim().replace(/(\d),(\d)/g, '$1.$2'), part = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(plain), one = /^(\d+(?:\.\d+)?)\s*%?$/.exec(plain)
  if (part) return Number(part[2]) > 0 ? Number(part[1]) / Number(part[2]) : null
  return one ? Number(one[1]) / 100 : null
}
export type Sum = { sofar: number | null; done: number; left: number; needed: number | null; bad: number[] }
export function sumUp(course: Course): Sum {
  let got = 0, done = 0, left = 0
  const bad: number[] = []
  for (const mark of course.marks) {
    // One with nothing said of what it counts for counts as much as another.
    const weight = mark.counts.trim() ? Number(mark.counts.replace('%', '').replace(',', '.')) : 1, share = mark.got.trim() ? shareOf(mark.got) : null
    if (!Number.isFinite(weight) || weight < 0 || (mark.got.trim() && share === null)) { bad.push(mark.id); continue }
    if (share === null) left += weight; else { got += share * weight; done += weight }
  }
  const aim = shareOf(course.aim)
  return { sofar: done ? got / done : null, done, left, needed: aim !== null && left > 0 ? (aim * (done + left) - got) / left : null, bad }
}
