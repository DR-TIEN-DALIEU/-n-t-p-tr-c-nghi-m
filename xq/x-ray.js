const image = document.querySelector("#image");
const brightnessInput = document.querySelector("#brightness");
const contrastInput = document.querySelector("#contrast");
const bVal = document.querySelector("#bVal");
const cVal = document.querySelector("#cVal");
const linkInput = document.querySelector("#img");

function updateImage() {
  const b = brightnessInput.value;
  const c = contrastInput.value;
  bVal.textContent = `${b}%`;
  cVal.textContent = `${c}%`;
  image.style.filter = `brightness(${b / 100}) contrast(${c / 100})`;
}

brightnessInput.addEventListener("input", updateImage);
contrastInput.addEventListener("input", updateImage);

document.querySelector("#reset").addEventListener("click", () => {
  brightnessInput.value = 100;
  contrastInput.value = 100;
  updateImage();
});

document.querySelector("#load").addEventListener("click", () => {
  const url = linkInput.value.trim();
  if (url) image.src = url;
});

image.src = linkInput.value;
updateImage();
