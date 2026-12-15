'use strict';

{
  // ============================================
  // 設定値
  // ============================================
  const STUB_DELAY = 500; // スタブが返事をするまでの待ち時間（ミリ秒）。検索中の表示や連打対策を確かめるため


  // ============================================
  // 本物のfetchを取っておく（スタブを使わないときに使う）
  // ============================================
  const realFetch = window.fetch.bind(window);


  // ============================================
  // fetchをスタブ入りのものに置き換える
  // ============================================
  window.fetch = async (url, options) => {
    // URLを分解して、送り先と郵便番号・limitを取り出す
    const requestUrl = new URL(url);

    // zipcloud以外への問い合わせは、本物のfetchにそのまま任せる
    if (requestUrl.hostname !== 'zipcloud.ibsnet.co.jp') {
      return realFetch(url, options);
    }

    const zipcode = requestUrl.searchParams.get('zipcode');
    const limit = Number(requestUrl.searchParams.get('limit')) || 20;

    // テスト用の郵便番号でなければ、本物のAPIに問い合わせる
    if (!isStubZipcode(zipcode)) {
      return realFetch(url, options);
    }

    console.info(`[スタブ] 郵便番号 ${zipcode} はスタブの結果を返します`);

    // 本物のAPIのように、少し待ってから返事をする
    await wait(STUB_DELAY);

    return createStubResponse(zipcode, limit);
  };


  // ============================================
  // テスト用の郵便番号かどうか
  // ============================================
  function isStubZipcode(zipcode) {
    if (zipcode === null) {
      return false;
    }
    return zipcode.startsWith('000') || zipcode.startsWith('999999');
  }


  // ============================================
  // 郵便番号ごとに、スタブの返事を作る
  // ============================================
  function createStubResponse(zipcode, limit) {
    // --- エラーを試すケース ---
    switch (zipcode) {
      case '9999990':
        // resultsが空の配列
        return createJsonResponse({ status: 200, message: null, results: [] });

      case '9999991':
        // resultsが配列でない
        return createJsonResponse({ status: 200, message: null, results: 'これは配列ではありません' });

      case '9999992':
        // APIのstatusが400
        return createJsonResponse({ status: 400, message: '必須パラメータが指定されていません。', results: null });

      case '9999993':
        // HTTP 500（サーバーのエラー）
        return new Response('Internal Server Error', { status: 500 });

      case '9999994':
        // 通信の失敗（本物のfetchと同じくTypeErrorを投げる）
        throw new TypeError('Failed to fetch（スタブ）');
    }

    // --- 件数を試すケース（000で始まる：後ろ4桁を件数にする） ---
    if (zipcode.startsWith('000')) {
      const total = Number(zipcode.slice(3));

      // 0件なら、本物のAPIと同じくresultsはnull
      if (total === 0) {
        return createJsonResponse({ status: 200, message: null, results: null });
      }

      // 本物のAPIと同じく、limitより多くは返さない
      const returnCount = Math.min(total, limit);
      return createJsonResponse({ status: 200, message: null, results: createTestResults(zipcode, returnCount) });
    }

    // 999999で始まるが、上のどれにも当てはまらないとき
    return createJsonResponse({ status: 200, message: null, results: null });
  }


  // ============================================
  // テスト用の住所データを、指定した件数だけ作る
  // ============================================
  function createTestResults(zipcode, count) {
    const results = [];

    for (let i = 1; i <= count; i++) {
      results.push({
        zipcode: zipcode,
        prefcode: '99',
        address1: 'テスト県',
        address2: 'テスト市',
        address3: `テスト町${i}`,
        kana1: 'ﾃｽﾄｹﾝ',
        kana2: 'ﾃｽﾄｼ',
        kana3: `ﾃｽﾄﾁｮｳ${i}`,
      });
    }

    return results;
  }


  // ============================================
  // JSONの返事（Response）を作る
  // ============================================
  function createJsonResponse(data) {
    return new Response(JSON.stringify(data), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }


  // ============================================
  // 指定した時間だけ待つ
  // ============================================
  function wait(ms) {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }
}