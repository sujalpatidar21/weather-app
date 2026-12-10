const searchForm = document.querySelector(".search-form");
const cityInput = document.querySelector(".search-input");

searchForm.addEventListener("submit", (event) => {
  event.preventDefault(); // stop the page reloading
  const city = cityInput.value.trim();
  if (!city) return;
  console.log(`Search for: ${city}`); // fetch real weather here later
});
