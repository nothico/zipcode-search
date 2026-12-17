'use strict';

{
  // ============================================
  // 設定値
  // ============================================
  const MAX_RESULTS = 200; // 表示する最大件数
  const API_LIMIT = MAX_RESULTS + 1; // APIから取ってくる件数（上限を超えているか判断するため1件多く取る）
  const PER_PAGE = 50; // 1ページに表示する件数
  const API_URL = 'https://zipcloud.ibsnet.co.jp/api/search'; // 本番のAPI
  const STUB_API_URL = './stub/search.json'; // debugモードで使うスタブのAPI（テスト用JSON）


  // ============================================
  // HTMLからの変数定義
  // ============================================
  const form = document.getElementById('search-form'); // 検索フォーム
  const zipcodeInput = document.getElementById('zipcode'); // 郵便番号の入力欄
  const searchButton = document.getElementById('search-btn'); // 検索ボタン
  const clearButton = document.getElementById('clear-btn'); // クリアボタン
  const debugCheckbox = document.getElementById('debug-mode'); // debugモードのチェックボックス
  const message = document.getElementById('message'); // エラーなどのメッセージを出す場所
  const count = document.getElementById('count'); // 件数を出す場所
  const result = document.getElementById('result'); // 検索結果を出す場所
  const pagerTop = document.getElementById('pager-top'); // ページャーを出す場所（結果の上）
  const pagerBottom = document.getElementById('pager-bottom'); // ページャーを出す場所（結果の下）
  const copyMessage = document.getElementById('copy-message'); // コピーのメッセージを出す場所


  // ============================================
  // 検索結果の状態
  // ============================================
  let allResults = []; // 表示する検索結果（最大200件）
  let currentPage = 1; // 今表示しているページ


  // ============================================
  // 初期化の実行
  // ============================================
  init();


  // ============================================
  // 初期化（HTMLの部品がそろっているか確かめて、イベントを登録する）
  // ============================================
  function init() {
    // id と、その id で探した部品の組み合わせ
    const requiredElements = {
      'search-form': form,
      'zipcode': zipcodeInput,
      'search-btn': searchButton,
      'clear-btn': clearButton,
      'debug-mode': debugCheckbox,
      'message': message,
      'count': count,
      'result': result,
      'pager-top': pagerTop,
      'pager-bottom': pagerBottom,
      'copy-message': copyMessage,
    };

    // 見つからなかった（nullだった）部品の id を集める
    const missingIds = Object.keys(requiredElements).filter((id) => requiredElements[id] === null);

    // 1つでも見つからなければ、どれがないかをコンソールに出して止める
    if (missingIds.length > 0) {
      console.error(`HTMLの部品が見つかりません：${missingIds.join(', ')}`);
      return;
    }

    // --- イベントの登録 ---
    form.addEventListener('submit', handleSearch); // フォーム送信時（検索ボタン・Enterボタン押下時）
    clearButton.addEventListener('click', clearInput); // クリアボタン押下時
  }


  // ============================================
  // 検索処理（フォーム送信時の全体の流れ）
  // ============================================
  async function handleSearch(event) {
    // フォームの本来の送信（ページ読込み直し）を止める
    event.preventDefault();

    // 前回の表示を消しておく
    clearDisplay();

    // --- ノーマライズ：入力値の形をそろえる ---
    const zipcode = normalizeZipcode(zipcodeInput.value);

    // --- バリデーション：入力値が正しいか確かめる ---
    const errorMessage = validateZipcode(zipcode);
    if (errorMessage !== null) {
      showMessage(errorMessage);
      return; // ここで処理を終わる（APIは呼ばない）
    }

    // --- 検索中の準備 ---
    // 検索中は検索ボタンを押せないようにする（連打対策）
    searchButton.disabled = true;
    showMessage('検索中...');

    try {
      // --- APIで住所を検索する ---
      const data = await fetchAddress(zipcode);

      // statusが200以外なら、API側のエラー
      if (data.status !== 200) {
        showMessage('検索中にエラーが発生しました。');
        return;
      }

      // 該当する住所がないとき、resultsはnull（空っぽ）で返ってくる
      if (data.results === null) {
        showMessage('該当する住所が見つかりませんでした。');
        return;
      }

      // resultsが配列でなければ、想定外の返事
      if (!Array.isArray(data.results)) {
        showMessage('検索結果を正しく受け取れませんでした。');
        return;
      }

      // 配列でも0件なら、見つからなかった扱い
      if (data.results.length === 0) {
        showMessage('該当する住所が見つかりませんでした。');
        return;
      }

      // 見つかったので「検索中...」を消して、件数と1ページ目を表示する
      showMessage('');
      showCount(data.results.length);
      allResults = data.results.slice(0, MAX_RESULTS);
      showPage(1);
      clearInput(); // 検索できたので入力欄を空にする

    } catch (error) {
      // 原因を調べられるように、エラーの中身をコンソールに出す
      console.error(error);

      if (error instanceof TypeError) {
        // 通信そのものが失敗したとき（ネットが切れているなど）
        showMessage('通信エラーが発生しました。時間をおいて再度お試しください。');
      } else {
        // HTTPエラーや、返事がJSONでなかったときなど
        showMessage('検索結果を正しく受け取れませんでした。');
      }

    } finally {
      // 成功・失敗どちらでも、検索が終わったら検索ボタンを押せる状態に戻す
      searchButton.disabled = false;
    }
  }


  // ============================================
  // ノーマライズ（入力値の形をそろえる）
  // ============================================
  function normalizeZipcode(value) {
    // 前後のスペースを取り除く
    let zipcode = value.trim();

    // 全角数字を半角に変換する
    zipcode = toHalfWidth(zipcode);

    // ハイフンを取り除く（半角「-」と全角「－」の両方）
    zipcode = zipcode.replace(/[-－]/g, '');

    return zipcode;
  }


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
  // バリデーション（入力値が正しいか確かめる）
  // 問題があればエラーメッセージを、なければnullを返す
  // ============================================
  function validateZipcode(zipcode) {
    // 空ならエラー
    if (zipcode === '') {
      return '郵便番号を入力してください。';
    }

    // 数字7桁でなければエラー
    // /^\d{7}$/ は「最初から最後まで、数字がちょうど7個」という意味
    if (!/^\d{7}$/.test(zipcode)) {
      return '郵便番号は7桁の数字で入力してください。';
    }

    return null;
  }


  // ============================================
  // 問い合わせ先のURLを作る
  // debugモードなら問い合わせ先だけをスタブに入れ替え、パラメータの付け方は本番と同じにする
  // ============================================
  function createRequestUrl(zipcode) {
    // 問い合わせ先（debugモードならスタブ、そうでなければ本番のAPI）
    const baseUrl = debugCheckbox.checked ? STUB_API_URL : API_URL;

    if (debugCheckbox.checked) {
      console.info(`[debugモード] スタブを使います：${baseUrl}`);
    }

    // パラメータの付け方は、本番もdebugモードも同じ
    return `${baseUrl}?zipcode=${zipcode}&limit=${API_LIMIT}`;
  }


  // ============================================
  // APIで住所を検索
  // ============================================
  async function fetchAddress(zipcode) {
    // APIにリクエストを送り、返事が来るまで待つ
    const response = await fetch(createRequestUrl(zipcode));

    // HTTPステータスが正常（200番台）でなければ、エラーとして呼んだ側に知らせる
    if (!response.ok) {
      throw new Error(`HTTPエラー：${response.status}`);
    }

    // 返ってきたJSONを、JSで扱えるデータに変換して返す
    return await response.json();
  }


  // ============================================
  // 入力欄より下の表示をすべて消す（新しく検索したとき）
  // ============================================
  function clearDisplay() {
    message.textContent = '';
    count.textContent = '';
    result.textContent = '';
    pagerTop.textContent = '';
    pagerBottom.textContent = '';
    copyMessage.textContent = '';
    allResults = [];
    currentPage = 1;
  }


  // ============================================
  // メッセージを表示
  // ============================================
  function showMessage(text) {
    message.textContent = text;
  }


  // ============================================
  // 件数を表示
  // ============================================
  function showCount(total) {
    // 200件を超えているときは、件数の代わりに案内を出す
    if (total > MAX_RESULTS) {
      count.textContent = `${MAX_RESULTS}件を超えているため、一部のみ表示しています。`;
    } else {
      count.textContent = `${total}件見つかりました。`;
    }
  }


  // ============================================
  // 指定したページを表示
  // ============================================
  function showPage(page) {
    currentPage = page;

    // 表示する範囲（例：2ページ目なら51件目〜100件目）を切り出す
    const start = (page - 1) * PER_PAGE;
    const end = start + PER_PAGE;
    showResults(allResults.slice(start, end));

    showPager();
  }


  // ============================================
  // ページを切り替える（ページャー押下時）
  // ============================================
  function changePage(page) {
    showPage(page);

    // 前のページでのコピーのメッセージを消す
    copyMessage.textContent = '';

    // 件数の表示があるあたりまでスクロールで戻す
    count.scrollIntoView({ behavior: 'smooth' });
  }


  // ============================================
  // 検索結果を画面に表示
  // ============================================
  function showResults(results) {
    // 前に表示していた結果を消す
    result.textContent = '';

    // 1件ずつ部品を作って、結果を出す場所に追加する
    results.forEach((item) => {
      result.appendChild(createResultItem(item));
    });
  }


  // ============================================
  // 検索結果1件分の部品を作る（住所＋コピーボタン）
  // ============================================
  function createResultItem(item) {
    // 表示する文字（コピーする文字も同じ）
    const text = formatAddress(item);

    // 1件分の入れ物（<div>）を作る
    const row = document.createElement('div');
    row.className = 'result-item';

    // 郵便番号と住所の<p>を作る
    const p = document.createElement('p');
    p.textContent = text;

    // コピーボタンを作る
    const copyButton = document.createElement('button');
    copyButton.type = 'button';
    copyButton.className = 'copy-btn';
    copyButton.textContent = 'コピー';
    copyButton.addEventListener('click', () => {
      copyToClipboard(text);
    });

    // 入れ物に<p>とボタンを入れて返す
    row.appendChild(p);
    row.appendChild(copyButton);
    return row;
  }


  // ============================================
  // 住所を「〒100-0001 東京都千代田区千代田」の形にする
  // ============================================
  function formatAddress(item) {
    // 郵便番号を「100-0001」の形にする（前3桁と後ろ4桁に分けてハイフンでつなぐ）
    const formattedZip = `${item.zipcode.slice(0, 3)}-${item.zipcode.slice(3)}`;

    // 都道府県・市区町村・町域をつなげる
    return `〒${formattedZip} ${item.address1}${item.address2}${item.address3}`;
  }


  // ============================================
  // ページャーを表示（結果の上と下の2か所）
  // ============================================
  function showPager() {
    // 前のページャーを消す
    pagerTop.textContent = '';
    pagerBottom.textContent = '';

    // 全部で何ページあるか（例：120件なら 120 ÷ 50 = 2.4 → 切り上げて3ページ）
    const totalPages = Math.ceil(allResults.length / PER_PAGE);

    // 1ページで収まるときは、ページャーを出さない
    if (totalPages <= 1) {
      return;
    }

    // 上と下に、同じページャーをそれぞれ作る
    buildPager(pagerTop, totalPages);
    buildPager(pagerBottom, totalPages);
  }


  // ============================================
  // 指定した場所にページャーのボタンを並べる（前へ 1 2 3 4 次へ）
  // container：ボタンを並べる場所、totalPages：全部のページ数
  // ============================================
  function buildPager(container, totalPages) {
    // 「前へ」ボタン（1ページ目では押せない）
    container.appendChild(createPagerButton('前へ', currentPage - 1, currentPage === 1));

    // ページ番号のボタン（今いるページは押せない）
    for (let i = 1; i <= totalPages; i++) {
      const button = createPagerButton(String(i), i, i === currentPage);
      if (i === currentPage) {
        button.classList.add('is-current');
      }
      container.appendChild(button);
    }

    // 「次へ」ボタン（最後のページでは押せない）
    container.appendChild(createPagerButton('次へ', currentPage + 1, currentPage === totalPages));
  }


  // ============================================
  // ページャーのボタンを1つ作る
  // label：ボタンの文字、page：押したときに移動するページ、disabled：押せない状態にするか
  // ============================================
  function createPagerButton(label, page, disabled) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pager-btn';
    button.textContent = label;
    button.disabled = disabled;
    button.addEventListener('click', () => {
      changePage(page);
    });
    return button;
  }


  // ============================================
  // 入力欄の値を消す（クリアボタン押下時・住所が見つかったとき）
  // ============================================
  function clearInput() {
    zipcodeInput.value = '';
  }


  // ============================================
  // クリップボードにコピー（コピーボタン）
  // ============================================
  async function copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      copyMessage.textContent = 'クリップボードにコピーしました。';
    } catch (error) {
      copyMessage.textContent = 'コピーできませんでした。';
    }
  }
}