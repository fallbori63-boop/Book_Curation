(() => {
  const data = window.BOOK_SITE_DATA;
  const buttons = [...document.querySelectorAll("[data-genre]")];
  const title = document.getElementById("genre-title");
  const description = document.getElementById("genre-description");
  const count = document.getElementById("book-count");
  const list = document.getElementById("book-list");
  const note = document.getElementById("data-note");
  const updated = document.getElementById("updated-at");

  const formatNumber = (value) => value == null ? "-" : new Intl.NumberFormat("ko-KR").format(value);
  const formatRating = (value) => value == null ? "-" : Number(value).toFixed(1);

  function bookCard(book) {
    const article = document.createElement("article");
    article.className = "book-card";
    article.innerHTML = `
      <div class="book-rank" aria-label="종합 ${book.rank}위">${String(book.rank).padStart(2, "0")}</div>
      <div>
        <h3 class="book-title"></h3>
        <p class="book-byline"></p>
      </div>
      <div class="metric-grid" aria-label="순위 및 평가 정보">
        <div class="metric"><span>YES24 순위</span><strong>${book.yesRank}위</strong></div>
        <div class="metric"><span>알라딘 순위</span><strong>${book.aladinRank}위</strong></div>
        <div class="metric"><span>YES24 판매지수</span><strong>${formatNumber(book.yesSales)}</strong></div>
        <div class="metric"><span>알라딘 세일즈포인트</span><strong>${formatNumber(book.aladinSales)}</strong></div>
        <div class="metric"><span>YES24 평점</span><strong>${formatRating(book.yesRating)}</strong></div>
        <div class="metric"><span>알라딘 평점</span><strong>${formatRating(book.aladinRating)}</strong></div>
      </div>
      <div class="store-links">
        <a class="store-link" target="_blank" rel="noopener noreferrer">YES24 보기</a>
        <a class="store-link" target="_blank" rel="noopener noreferrer">알라딘 보기</a>
      </div>`;
    article.querySelector(".book-title").textContent = book.title;
    article.querySelector(".book-byline").textContent = `${book.authors} · ${book.publisher} · ${book.publicationDate}`;
    const links = article.querySelectorAll(".store-link");
    links[0].href = book.yesUrl;
    links[1].href = book.aladinUrl;
    return article;
  }

  function showGenre(key, updateHash = true) {
    const genre = data.genres[key] || data.genres.general;
    buttons.forEach((button) => {
      const active = button.dataset.genre === key;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    title.textContent = genre.label;
    description.textContent = genre.description;
    count.textContent = genre.books.length;
    list.replaceChildren(...genre.books.map(bookCard));
    if (updateHash) history.replaceState(null, "", `#${key}`);
  }

  buttons.forEach((button) => button.addEventListener("click", () => showGenre(button.dataset.genre)));
  note.textContent = data.note;
  updated.textContent = `데이터 수집: ${new Date(data.generatedAt).toLocaleString("ko-KR")}`;
  const initial = location.hash.slice(1);
  showGenre(data.genres[initial] ? initial : "general", false);
})();
