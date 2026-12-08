/* 배포 설정: 웹앱 주소가 바뀌면 API_URL 한 줄만 고치면 된다. */
window.APP_CONFIG = {
  // Apps Script [배포 > 웹 앱] 주소 (https://script.google.com/macros/s/.../exec)
  API_URL: "https://script.google.com/macros/s/AKfycbzas-EhEcQptCmkQpoXLPoyZB_74Z3iMVh6TNwosg-xiNkillTB7drBe1toZRVhtvo/exec",
  // 로고: 먼저 로컬 사본, 실패하면 원본 주소, 둘 다 실패하면 글자로 대체
  LOGO_LOCAL: "assets/logo.png",
  LOGO_REMOTE: "https://dept.kiwu.ac.kr/ajaxf/CMN_SVC/FileView.do?GBN=X01&SITE_GROUP_NO=3&SITE_NO=65",
  LOGO_TEXT: "경인여자대학교"
};
