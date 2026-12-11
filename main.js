{
// ============================================
// HTMLからの変数定義
// ============================================
const form = document.getElementById('search-form'); // 検索フォーム
const zipcodeInput = document.getElementById('zipcode'); // 郵便番号の入力欄
const message = document.getElementById('message'); // メッセージを出す場所
const result = document.getElementById('result'); // 検索結果を出す場所


// ============================================
// フォーム送信時
//    （検索ボタン・Enterボタン押下時）
// ============================================
form.addEventListener('submit', async (event) => {
  // フォームの本来の送信（ページ読込み直し）を止める
  event.preventDefault();

  // 前回のメッセージと結果を消しておく
  message.textContent = '';
  result.textContent = '';

  // --- バリデーションチェック1：値を取り出して、前後のスペースを取り除く ---
  let zipcode = zipcodeInput.value.trim();

  // --- バリデーションチェック2：空ならエラー ---
  if (zipcode === '') {
    message.textContent = '郵便番号を入力してください。';
    return; // ここで処理を終わる（APIは呼ばない）
  }

  // --- バリデーションチェック3：全角数字を半角に変換する ---
  zipcode = toHalfWidth(zipcode);

  // --- バリデーションチェック4：ハイフンを取り除く（半角「-」と全角「－」の両方） ---
  zipcode = zipcode.replace(/[-－]/g, '');

  // --- バリデーションチェック5：数字7桁でなければエラー ---
  // /^\d{7}$/ は「最初から最後まで、数字がちょうど7個」という意味
  if (!/^\d{7}$/.test(zipcode)) {
    message.textContent = '郵便番号は7桁の数字で入力してください。';
    return;
  }

  // --- APIを呼ぶ ---
  message.textContent = '検索中...';

  try {
    // APIにリクエストを送り、返事が来るまで待つ
    const response = await fetch(`https://zipcloud.ibsnet.co.jp/api/search?zipcode=${zipcode}`);

    // 返ってきたJSONを、JSで扱えるデータに変換する
    const data = await response.json();
    
 

    // statusが200以外なら、API側のエラー
    if (data.status !== 200) {
      message.textContent = '検索中にエラーが発生しました。';
      return;
    }

    // 該当する住所がないとき、resultsはnull（空っぽ）で返ってくる
    if (data.results === null) {
      message.textContent = '該当する住所が見つかりませんでした。';
      return;
    }

    // 見つかったので「検索中...」を消して、結果を表示する
    message.textContent = '';
    showResults(data.results);

  } catch (error) {
    // 通信そのものが失敗したとき（ネットが切れているなど）
    message.textContent = '通信エラーが発生しました。時間をおいて再度お試しください。';
  }
});

// ============================================
// 全角数字を半角数字に変換
// ============================================
function toHalfWidth(str) {
  // [０-９] に当てはまる文字を1つずつ見つけて、半角に置き換える
  return str.replace(/[０-９]/g, (char) => {
    // 全角数字と半角数字は、文字番号が 0xFEE0 だけずれているので、その分を引く
    return String.fromCharCode(char.charCodeAt(0) - 0xFEE0);
  });
}

// ============================================
// 検索結果を画面に表示
// ============================================
function showResults(results) {
  // 1つの郵便番号に複数の住所があることもあるので、1件ずつ順番に処理する
  results.forEach((item) => {
    // <p>タグを新しく作る
    const p = document.createElement('p');

    // 郵便番号を「100-0001」の形にする（前3桁と後ろ4桁に分けてハイフンでつなぐ）
    const formattedZip = `${item.zipcode.slice(0, 3)}-${item.zipcode.slice(3)}`;

    // 都道府県・市区町村・町域をつなげて表示する
    p.textContent = `〒${formattedZip} ${item.address1}${item.address2}${item.address3}`;

    // 作った<p>を、結果を出す場所に追加する
    result.appendChild(p);
  });
}
}