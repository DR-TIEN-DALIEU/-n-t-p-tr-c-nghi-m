const div = document.querySelector("#poll");
const input = document.querySelector("#poll_id");
const openDirect = document.querySelector("#openDirect");

function addQuestion(delta) {
  const id = parseInt(input.value, 10) || 1841;
  const nextId = id + delta;
  input.value = nextId;
  const url = `https://bsgdtphcm.vn/ecg/ecg_poll2.php?poll_id=${nextId}`;
  openDirect.href = url;
  div.innerHTML = "";
  const iframe = document.createElement("iframe");
  iframe.src = url;
  iframe.title = `ECG poll ${nextId}`;
  div.appendChild(iframe);
}

input.addEventListener("keyup", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    addQuestion(0);
  }
});

document.addEventListener("keyup", (e) => {
  if (document.activeElement === input) return;
  if (e.key === "ArrowRight") addQuestion(1);
  if (e.key === "ArrowLeft") addQuestion(-1);
});

document.querySelector("#ok").addEventListener("click", () => addQuestion(0));
document.querySelector("#next").addEventListener("click", () => addQuestion(1));
document.querySelector("#pre").addEventListener("click", () => addQuestion(-1));

addQuestion(0);
