/* Movily shell: the header, the navigation, «Мої списки» and the CUB sign-in window, exactly as in the
   Movily mock-up, wired to the real Lampa:
   - every navigation pill triggers Lampa's own menu item (same as the left menu), the search field opens
     Lampa's search, the gear opens Lampa's settings;
   - «Вхід» uses the same CUB device code API as Lampa and stores it the same way (account / account_email),
     «Вийти» is Lampa.Account.logoff;
   - «Мої списки» opens Lampa's own bookmarks / history screen; the chips filter its cards.
   The mock-up's markup and CSS live in a Shadow DOM, so they stay word for word and never clash with
   Lampa's styles. The switch is Settings > Interface > «Шапка Movily» (on by default). */
(function () {
  'use strict';
  if (window.__movily_shell) return;
  window.__movily_shell = true;

  var KEY = 'movily_shell';
  var LOGO = 'data:image/png;base64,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';
  var CSS = "\n:host{color-scheme:dark;--bg:#0f0f0f;--fg:#fff;--muted:#aaa;--chip:#272727;--chip-active:#fff;--chip-active-fg:#0f0f0f;--logo-bg:#fff;--logo-fg:#0f0f0f;\nbox-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}\n*{box-sizing:border-box}\n\nheader{position:relative;background:transparent;-webkit-backdrop-filter:none;backdrop-filter:none;z-index:5}\n.top{display:flex;align-items:center;justify-content:space-between;padding:7px 15px 1px}\n.brand{display:flex;align-items:center;gap:7px;font-weight:700;font-size:21px;letter-spacing:-.04em}\n.logo{width:26px;height:26px;background:var(--fg);-webkit-mask:url(data:image/png;base64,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) center/contain no-repeat;mask:url(data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAACgCAYAAACLz2ctAAAY0UlEQVR42u2debRdVX3HP+e895JHEpIwJCQ0EAkggQYBQ5AhJAyColCoCtpaZKFUl6KsagetVm1rV6muWqQWXGXV0tq5lkFQAcFCIcxDBDEMghCQySQQSIAM757bP/b+cX45OffeM+1zzr337LXueu8l95679+/33b95/7ZH/w0PGAEC+5IxA9gLOATYCVgMzLPv9ewrAF4HngBWAb8E7gGeBbaoZ40A7cjzm+GImf00Vx9oqX/bBzgGOA44DJgDTE353HUWiDcBP7Y/N9j/8+3PBohDPkbU75OB9wLfAzZaSaVfgQVpklcQ8/lngAutJNXf7zVsGL7hKyk0BTjXqk4NmAn76gSoXi8BrDxH/r0FXAYc0WEjNGOIpN5ZwM8i4JjICLherxawNQLQbwGz1aZopOGA26Ui9d4MXB6Rdi0HoOv00iB/EjgzIp2bMcBO0e8Aa5RUKhN40ZeWiN8GpjUqeTDtPYBJwDc7ML/KV0vZiPcCi+x8RxvWDQ74xoGrYtRfnV6yIZ4HljWScLDA933L3C01BF4UhAHwEnBkIwn73+GYAlxbM5Xb67XJ/lyvJGEDwj4Dn6iu7/SJ5IuzC9vAiw0I+zfOd26fSb64UI1IwqUNCPvL7jsIeI3sWYy6ScKXgKMaEPaH3bcDsDLCwPYAgPBFTHFE4x3XXPX+QUSFDcJL1rIBOLqRhPVUvR6mTm/dAKjeXuq4AWFNpd8/DKD066SOG8ekZo7H3jbcEgyg9ItTx68AyxsQdgdFWc4HmIqSMQu+QS5rkmMDOwJXWnU80YCwOs8XYCam/H1QPN806ng9TbC6ctvv5CEDX6OOa6SCNQDbQ7gBtTpe1qjj8tXvFMLzHMMmAaPq+GWajEnpUvagIfF+09iEQ6+O/RK/49gh8X6T0CPAHKS/CnOueWjVcRkAlEPdyxplsB0Ip1ubcGljE7q1/6ZiDnwPs/3XyyZcHokYNKPA8MtxhGdsG+A1NmFpKliaAp1g/241e7KrTXglTcbEiQq+ncEuPmiqaGoMvj0x9XGNCm7UcakqWOy/QzGdBFo0PVWS8KNl1fH3rO080OrYJQAl3XZK5O9m9N64YhNe1oRo8qnfScDDTfgllzpeR9girgFhSsm6CNjc2H+5q2hexmRMBg6EvuPnLrNSsLH/8qljyZgMXBWNKwBK+u34BkOFxgmvauKEye2/aZimjo3916jj0tWGqF85dtnYf8XnjgeivN9lGGapims19l+x6ni6jRMu73d17AKAUu+3NKKSXdma0r5Xd8vXB94HFYQzgasZ8nrCTvbfXGCtw/BLmu6p0esXBlEd9+3h91EHu7MFvBXYxRLIK1ji+crOfBrT4Gg9pgvBBOaarqnAAcACwobishlGBkwSijo+GVP0MWrpMNQOyF9SfPWLftZ3MSVes7vMZQfMVV4fBX4UkRzBAErCFxnyKhpP/byj4PCLNK9chTlbEpUEI5FXnG27DHMXXHsAQ0O6imZoQzTC9HmWEEXZfwK+a4CdI6DzemyIuPedp+Y3QROiGZghiz29QAkj4LtaqfesNpyWjAcCjw0wCF8ZRhDKQi+hmJ7PAoybrFPhFRQ2knnuDfx8gEG4jiE6/O4p1fhAARJQPrsa2MNBzFKk6HzgkQG2CdcwJKVcuvvBRE77L7DP2AKcmFPtJgHhfpiOXUGNQKgD6zrA3jTJ7KLWPOBT5L/vQwD8Nw7BF1XHb88Q4C76FSQAWiuluTChQDjQ6lgk4OU5bSoh/sPW4y3jbl5hyJcrtAej3/kQ5uaoi4GLMFeYPZwxhKQdk4E86KS7Xz2dU/2Kujm5BOkXDdeMAndWYA8K+DZjbow6DpjcIbD+HuCGDDTWIZqBixMKSI7OyTxhxOUOnI6kEnwR5g64MrIl2ua8Djgkhq76pcf5GbI6A9upVYjzhRwqTJixAXNLetkA1Ou4sARVrMH3OQWEkS4Bds++T+b5hxnmqYtaByZtJ0C5IQfjynQ8uq3DwxRRrMFdIW2g1nuOAlfSNXsKNH+bgea6A0PfS0JfxdM25nA8AuBXlvllOB69pOB5DqWgPPOTkQhCFrt1BLgnh2PS93fbCcPypN+EIX9cA0JIM6XpwBMOHBJZ61dygC9K+yXAqxlCSPqWz771joUIF9jFb80o/VbbsEtR6bYi1vQnBUtBec4VJCumSBNCuijjXLVjclQ/g/CujNJCCPbZihyPbmbFXhTXVEmk08/VRvMKmquHKbzdkNFu1bnjI/sJhMKo/awKyBKbCmzscJcCmVLk2q4oSArK512kFn2lhbLOVduEfZO2EyKenXHh8v4/rdDz7bY2DzitADtQ1vlVR4yVuS7EXP6dVVprEPZFsFoAcynpy68CZXvMq5n0Q81lB+AXOUCoU4vjDj18ryCJ3TfesWbQQxkYJGC9uIbSL87BysJUifdtxX0DcpGCp1BcKdz6Ogerxe44lPSVL4FizqIcjHEdL5Q5HUO2Ui0B7EUlbDLRIFMoph2erqKpZbBaiPmpDNJBpN9lNZZ+USn/WEqmioO1BphTUnhJ6PhViqlIr3WIRoh5FdlTQUtJl4KKAuMwGzAug6kXpmSqrPG8EjeZfMfblJYJCgRhbbxjAcAM4KmUkkHiYbfnUKGibu4jLDf3HTLVA96ZQg2L9HsU0xuxrNSipwDyIMVlcXScsBbqOM/lM9Ek/GhGyXugfc7pjiWMMHVHq06TrFcYdkoFJobQ8+tky0z1xWm7MfvzS6QrvxfGPUd4vtfL8N0e8Ef2ed8sgRjRau+tCTbYtRXZt9pxKrovT23OmAhobkpp/8n7/i6H2pTvvs4+6w7yJfTTbLjP9JAqoqK3EhaXjlTAGymmWE3xxRQahJWcthNGzyEsvwpSSMCtwOKMXqG8f3dMQaUUVu6eUZqm/d6DEm6wf6nYuxdAfBc3JWUTKlhdehWNfNFpGcISbeDeHEa5MPQ9EUKcVJIdONOaD3GbTjzO1zApsSqreoQOH8FdTWNhbUDSEkkaPkpSPUj5uX8nbLGWdSxXthjAwY4lYNsydT2m+DNu3dKU81IbCPZT0MbFfAFus/a5T/GNOnVruFIbp0s5+KoUElCkxUZMu7QswPfUd8vJNbl/5ArHoRi9u78UI1VE+r0CvIl61DR6DsIx3dTxK5RQwKBDIJtSBDol9ndNAc7HLEzpvl78T4k/xuhCrX0wBoDy+99XbPvFzfdfKSYrklQdO80dy6I+kdH7PSfH5OS7j1eAloVvsnaXSykoz93f2nla8gVKutdB+mkafxz3J/xyVdFkIdbyiK2R1H76QUq7MU4Cvpnw9iCxQyZbYLi2AwGetURGgdCzkuYx+3uQck0uhsxhpdrALhu268bp309jE/opiNXC9FtekuKzsjNWWA8yq3Eunzmkw78vLsmu2mjtXwGgbyXwBRkAVUYH/8etyVLGiIIw0RUSfoqHSyxsD0X8pM7DNTnVkzBrzw5SZL5jpsp6W5hzHVjiejbe9khK6Qduc8QimddYGzmr5snjHV+OKYyY6GYXp5GAAIdbRAcJmTZibaarlcrKInkEALtG5iM/D8WUTQW4T/w/oGyczcBfZ3jGOKZsarJjMHgKgGUNAeHOmAsW97Mb18/7UKwkS2rU6va6ebxDAdRumIoMHdrRqaG5jm0rmf9hav3/k3JtUl1zrA1dzHI4Z1F9Hy7JEenE/5+Qs9OZTr89T/L0myz44zldc1/Zee2Y7xcQHu84DCLzWIg5BRhYjZCmplGe8R92zgc49N7lmUdhAtJV3NknILwkzzqFuCdGwg9Jyu43WRGch8i9yr8E6L/rGICyEadbw/76jHb0foRneN/lMG4m893Zeu9VXRouIPytOP6kAcUy5dn2EqVyQ9I9mMLMtAZ6HCFn9TCmDyghvIEFzwZMlXSa03zyvo/ZaIJnPUbXY6PyhKu4O09SgV+zPNzGTvcTEE0MyKUpQCsguV45I3l38p4dANhWMUKX3p58z2RMHeKPlAmQZA0B5hqxD6hn/bpDYAjdt2CKQKoEYAtz/PYr0QiKn5D5c0me9NeAu7mAhctnd+3w/bKGfa136doT3gR8wzI2rRT4oKXl1hLjlwDPUO2Q5MFZmKTBGwUpSQF4OOYMSEBy9fuU2nlBAQCc0WOOe1lHqQw1nNaelUsSP9HBU3U9HiiJLr1CaePA57VASgrAI1MASR5+nw015C0Hks/u1IGI+jDO3JIIHaTc/XJGZH+rjkbUmsZKkNpPKtVX1R3K8t1nWHs9AEb8HuCTVMrxGXb+bRSbnO9msIsddmDFO73TBvIxZ6ijm2Z3K9ldZnDA3N38asV0EDt4EqozbC8Agmn9lYaxvrWPbiF79iNO2uzWZQ7ynnk1A6DYPkswuVFRxSINduli2xYpqZ+1JlFVjkgUU6fZSMCE34N4AO+wBJtIQCRRJc9iiiGLXPDUBDbZPhGJWJfxMQVGPcYIDz25ZPoWTBKhagDKxtsLe6jJT7B7Ds8g8u+18SevwAW3Euysg8kXcyya8S1rl54W2dR6TClJ6jxfk80owfBjuwFQiDcVk4HoRLxO4ycZvcVOxJtMssT9dOVZVq2GZe1nWmcjGsCXjbmH4/kK3x4uICJR1IbwrEky5vcg3sHA7BRemnzujoInPUOpYK8LUGcSBqy9Guz0EcIUlNdBW8wqab4v1UQCyjr3Bnb2e7zp7SQvIpX433q2LdosYrLjPWwlUbtTCXPPVQJQQi/H2U0cdxKwrZy8MkJGT2XQZK4A2LYbb4nfw5k4MQUzZaGPWiekSFtsNAHhgki4pg6e8IcSqL2ZJYSBAF6IOAJVDglNzfc7qNHAhj3SHPaRRa0syP6LeotJswYLKvb2JPe5APgNeufCJ0oC4Grg9ZpFB+b4XdTe2zClPGmj9Pc6kEBjCSSgfN9ba2LjnGqdol70Gy9pXptrEh3Q44BuAFyawmtqWwnVonP3gLxSJalEnVUT5+NDPTaiF1HBZYCjbvHRmX4MUSTgfEwGVbre2oBFq8AkdXfy/9MIz62UbQfqsv2DSXZ4a1pJJsPrVFsXGEsvvwMT903pTcrufRBzCKloxo+RvHBiT0zoqAoiSxXwuSkkzo6RKIKrsQXTvaBWoxMAF1vCJJUiwuxVSh0XAQBPSZakzJlB58oZ17QMMAUGJydwPnQT9DLKsgLCgoS6SMCgk1TR5y/SAGV1hQv0lP01uSIAYsE3g2RHFyDsI+1SKnsledypbVI/wkDpfnA06Uqp5H03OzKoR2LA3m3sUQUxLR0+nNJ2nkx5weG6AfBBP4ax8zFpkrQSRM7nujTu2wnmAKbaokwJKJmPwzClV0mcD33bwKQStAOERwHqMp7wY6TYESqkktT+8zDnDlx5WWkl6k4VEfQMwkB00jFeggRsZ4holLEh1voxkzwxIzh+gUl4e1Rn5Mr37lIyMVvWmTg1xmRIOucy6DK1BuDTNQP3+REi7ojJgGRRXy873GVp5zKzAufjFEz6rYr4Y1LajVfgnHXaDE9pFaz776XpfqXHaoeTnpxQWuhuAC6coW4EfX/NQhxxNJxZg3kIfe4CNvuRXXySkoZpx8MOJz0lJaB2UO93udsl9jcfOKFmdlYcDV1faZFGIt+qiSWMXZbR+3UtAYMMxC7zfrZ3W/OlRb3Urx6jNdgcolk3YDpLvNEyK8Ac6j4qwy4uI8g5O+HGyJI5yQM+KTQ9uwaSpRdN9qS8yptOQzqZ3YSpGfV95bEdaSVHGrUl6Sa5TdGVDfSWlO8fKWG3S2HnIYS3KNVR/erutn7FUloE3rflb02wZTkM902YLgiuxsKU7x8rEQxn2e/LU+rk2nHxCAt1q6oJFMF2P6ZpqYdNxUn3g5NyGNGbMVUwLiY9ibDlRtLhOr8qjtoMTPA5j/Ph47ZVrxyDPLBiJ0nif+cr06Utk9mLsNF3FvHcUjZgUbtZVNwCYBHp2ry5NrhlHr+JObowkeP7xggbL3kONoo0DV9SoZ0qRSL3Y262eiNbpNNvk3OELeSaUhe2y0l28q2Un3VJaGkwdG4BTPVxlwsWOiyxWqQqO1WE0mcwdYnbNag8Maf0ajvauaMpPUzdRnfcIVNl0y4mfwNOn7Ao1XPE/FMrtP/kmoZ/A/43TphMw9x9keVSO7EvXqDYA9bC0PeT/k5i+X2RI5tH5nYx+bvPy3zfFXl2UZvYwxRmPE01PaJb9jtfwIT5tivx8639lzdCPkZxRaBSzDCV8HbKdorPypjpQKqI7TIXOL0AgAeO5yp39M2rIPzSVt/5aUxvmu2aHPjWPkgb/4uOcYppsiNXHgTAXxA2MvRTLhzclGQJfc7BtFXLy1RhxuyCASiMnmPtrjblOx8tK5i+iLknejTOjveV9Mtjq40XIEXljtsJTC/l3yPbDTuBMi2KZKqsdQz47QKlPQXH6Dwl/S60IMx7SXgWu28U+GcrSLo6kVeS71JjuQfifTnsGH3Zy/swge1WRptFbLIvku4SmbR2aRGXQMtcbygI0D7hAacvUM0NSVvsz/9KGpFYkZOgssCvZQSgPhH2yQ4ORZb5FHmTugDZxxy8L4qxssa11q7M2tLYi9Dx8xWAL1Df99+E/Xx6bqq7CwLgXSkZrvO1uwDfIflNTEmY+qQNb3gFSBZh7lkFSr/oVWPSN3kSyYouJI+vN/xczM3t7RwaJA8G2sC3CDuZJcLC/QUQVQLRi2OkWpwk0QQ+MxIGCgpk6sk95pNEsggx97eSqmjGyvMeVc6IzDnuFadhfg34fcJu+K0KpN56tYlSbfqVBUxaJnFjBwLGVaccB/ywwy4qYkcGmLIfLS3IKFkOchxLk2fegbmRoFdueBKmvOoMTGXJOkd07DbfrervuwgrllJloTz74SUFeEry+f+0rv9zMe+Zi+k581HC3jOBo4CxpMsusPOhh40VdxB/N0yD8c+qUJUrb1KHSh60mknueZtkA/2TMNXe+2GOT0yKrNd1ClI2imzOFzD3JX9DZTxaaVXMLZhOWEUQV56xFvgB5oaejZhzxkswd6PNjjB8xDHBfOvp/zlh78Juduk8TI3facA7Ca+HKCOUEaRUX4Gioas0nrw0uJ+3IZYL2LbxZeowkmc9ltMLJHCv57RyhGvyzGfCerAPYUrH1tr/n4XJukyzam0hYW62LMnSCVjCo3ZMuMXD3d0iQYcQ1iMWeP+ogDeiJGMm725VwQvwI3ZNnH1V5pD02Sjmyokk10601Ger6KnsU17gWPNqNPLdW4DHMbeeXoU5SLRJYadFzp6Do8AvHSzKo/pm2FHV2o7YeZ5igPbc6jZ3l2qVGIfraeB268D9H/AY294MOqK839xjFHOnxxbc9yepengUe3ddPwNOq+5fAT+zEYkV9vcNMRtY1HOraKbsiLnZch/Kzxk2ww3gdHQhKs23Aj+1zueNFnTrOgAuCt7Cx6hF+73WU203/Otb0EUBp6XW48CdmBtMb2T7JgJexJkorZe0ZAh+SNhaohn9o1YD5TRoSfcsJqh9G6Zn4yq2v65VA7RNRb0DxRbYFZMK2olqaseakSw80lbeqh7rLeButz/vIwwzla5Ws3irLUzR4AdUyKIZ9VGr0TjkZivVVtgQyX2Y/ozRUI5XN8DFAVCKQN8BXNs4IrXwVuMC349h4nArbHjkcbbNPOjPBPSJPe+pyQfWZjiCMI/ajHIAFxcees6GRH5sQXcn2x99HWX7+GZfDd3Mp9VIwdLsuLjwyCsWcDfb193Amhg7zovYg309vIgID4DrMOeEGylYnB0X5zhstoC706rUuzFtjul3tZoXgIcQ3vfmKuE9TOERPR7HlL9db4H3CNvH3EYGGXC9hiz+fKo50NJvL0lNTRBf0PsicA3wZ8ChhCf1ojQfofyKm9pJQC3xRjFtFI5qVHFHxyHOjnvdhkdusB7rHR3sOOoeHqkKgFoVvwlTqDCd+jZfrNqOa2PSWius43AX4W2hmsYjg+Q4uAag9orfiylYHSZ7UAMuzo57yjoMN1pb+QG2vYlch1SCBnDZh+z2syn/mF8VdtzWDjbvWkws7nOYYtYZPey4ZjgA4TkRZg0C6CbY9mSX7vRwK/B1zLmQ3TuYKUPrOFQJwlafescCuIkOUnw18E/ARzB1kZ0AN9IArtrwzEmYpLdIioD6q9U4if0MJuD+acztAKMdNl6jVmsIwn0x1bTtmknDlpJycfG4W2w87gRM+Vnc+kYbtdofIJyKOWf7eoT5VdlxUUn8GqbK+0Jrxy3ooFYTN9BpRn2GVklvAS5n+5YNrtpXtLo8/yHgUmurLiQ+eN7YcQMUP9QMfjcmvxntzzKRI3wTJFCrVwBfxqS5xnuERxrQDag01BJxOXCJjZ11AlSSVxxgX8UEgP8K0/VqpwZwgyHJirINddR/DqbL03JM8HZf0l+b8DLmkPQtmMqRWzFVwXEboElzDTkAo06KLjGaamNrB1nvcyHmCOgObHs38SZMn8BHbZhkpQXgphjVH9f6oxl9OP4fkb/z5LdeMRkAAAAASUVORK5CYII=) center/contain no-repeat}\n.actions{display:flex;align-items:center;gap:12px}\n.actions .login{flex:none;display:block;border:0;border-radius:999px;background:var(--fg);color:var(--bg);font:inherit;font-size:13px;font-weight:600;padding:5px 12px;cursor:pointer;-webkit-tap-highlight-color:transparent}\n.actions button{background:none;border:0;color:var(--fg);padding:3px;cursor:pointer;display:flex}\n.actions svg{width:20px;height:20px}\n.actions .ico{padding:2px}\nnav{display:flex;flex-direction:column;align-items:center;gap:8px;padding:0 15px 10px}\nnav .row{display:flex;justify-content:center;gap:8px}\nnav a{flex:none;padding:7px 15px;border-radius:999px;background:var(--chip);color:var(--fg);text-decoration:none;font-size:14px;font-weight:500;white-space:nowrap;-webkit-tap-highlight-color:transparent;transition:background .2s,color .2s}\nnav a.active{background:var(--chip-active);color:var(--chip-active-fg)}\n.search{display:flex;align-items:center;gap:10px;height:44px;width:100%;margin:6px 0 10px;padding:0 15px;border-radius:0;background:var(--chip);color:var(--muted)}\n.search svg{width:20px;height:20px;flex:none}\n.search input{flex:1;min-width:0;height:100%;border:0;outline:0;background:none;color:var(--fg);font:inherit;font-size:16px}\n.search input::placeholder{color:var(--muted)}\n.search input{position:relative;z-index:2;-webkit-text-fill-color:#fff;color:#fff;opacity:1;caret-color:#fff;-webkit-appearance:none;appearance:none;-webkit-user-select:text;user-select:text;text-overflow:clip}\n.search.has-value input{-webkit-text-fill-color:transparent;color:transparent}\n.search.has-value input::placeholder{color:transparent;opacity:0}\nheader{transition:transform .38s cubic-bezier(.4,0,.2,1)}\nheader.hide,header.animating{will-change:transform}\nheader.hide{transform:translateY(calc(-1 * var(--hbar,98px)))}\n.hbar{transition:opacity .25s ease}\nheader.hide .hbar{opacity:0;pointer-events:none}\n\n/* ===== \u0412\u0445\u0456\u0434 (\u0441\u043a\u043b\u044f\u043d\u0430 \u043a\u0430\u0440\u0442\u043a\u0430 \u043f\u043e\u0432\u0435\u0440\u0445 \u0441\u0430\u0439\u0442\u0443) ===== */\n\n#auth{--auth-photo:none;position:fixed;inset:0;z-index:900;color:#fff;overflow-y:auto;-webkit-overflow-scrolling:touch;background:#1c2427;\n opacity:0;visibility:hidden;transform:scale(1.02);transition:opacity .35s ease,transform .35s ease,visibility .35s}\n#auth.open{opacity:1;visibility:visible;transform:none}\n#auth *{box-sizing:border-box}\n#auth .a-bg{position:fixed;inset:0;z-index:0;pointer-events:none}\n#auth .a-bg svg{width:100%;height:100%;display:block}\n#auth .a-photo{position:absolute;inset:0;background:var(--auth-photo) center/cover no-repeat}\n#auth .a-dim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,16,18,.15),rgba(10,16,18,.45))}\n#auth .a-wrap{position:relative;z-index:1;min-height:100%;display:flex;align-items:center;justify-content:center;\n padding:calc(env(safe-area-inset-top,0px) + 56px) 16px calc(env(safe-area-inset-bottom,0px) + 24px)}\n#auth .a-close{position:fixed;z-index:2;top:calc(env(safe-area-inset-top,0px) + 12px);right:14px;width:40px;height:40px;border-radius:50%;\n background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.35);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;\n -webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);-webkit-tap-highlight-color:transparent;padding:0}\n#auth .a-close svg{width:20px;height:20px}\n#auth .a-card{width:100%;max-width:380px;padding:28px clamp(20px,6vw,32px) 24px;border-radius:18px;\n background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.4);\n -webkit-backdrop-filter:blur(16px) saturate(1.2);backdrop-filter:blur(16px) saturate(1.2);box-shadow:0 20px 50px rgba(0,0,0,.35)}\n#auth h1{margin:0 0 22px;text-align:center;font-size:28px;font-weight:700;letter-spacing:-.01em;line-height:1.1;text-transform:lowercase}\n#auth .a-field{margin-bottom:14px}\n#auth .a-input{position:relative;display:flex;align-items:center;height:46px;border-radius:999px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.4);transition:border-color .2s,background .2s}\n#auth .a-input:focus-within{border-color:#fff;background:rgba(255,255,255,.1)}\n#auth .a-input.invalid{border-color:#ffb4ab}\n#auth .a-input input{flex:1;min-width:0;height:100%;padding:0 18px;border:0;outline:0;background:none;color:#fff;font:inherit;font-size:16px}\n#auth .a-input input::placeholder{color:rgba(255,255,255,.78)}\n#auth .a-input input:-webkit-autofill{-webkit-text-fill-color:#fff;transition:background-color 9999s ease-in-out 0s}\n#auth .a-input.has-eye input{padding-right:0}\n#auth .a-eye{flex:none;width:46px;height:100%;display:flex;align-items:center;justify-content:center;background:none;border:0;color:rgba(255,255,255,.8);cursor:pointer;padding:0;-webkit-tap-highlight-color:transparent}\n#auth .a-eye svg{width:20px;height:20px}\n#auth .a-eye .off{display:none}\n#auth .a-eye[aria-pressed=\"true\"] .on{display:none}\n#auth .a-eye[aria-pressed=\"true\"] .off{display:block}\n#auth .a-err{margin:6px 16px 0;color:#ffb4ab;font-size:13px;display:none}\n#auth .a-input.invalid + .a-err{display:block}\n#auth .a-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:2px 4px 16px;flex-wrap:wrap;font-size:13.5px}\n#auth .a-check{display:flex;align-items:center;gap:8px;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent}\n#auth .a-check input{position:absolute;opacity:0;pointer-events:none}\n#auth .a-tick{width:16px;height:16px;border-radius:4px;border:1.5px solid rgba(255,255,255,.8);display:flex;align-items:center;justify-content:center;transition:background .2s;flex:none}\n#auth .a-tick svg{width:12px;height:12px;color:#111;opacity:0;transition:opacity .15s}\n#auth .a-check input:checked + .a-tick{background:#fff}\n#auth .a-check input:checked + .a-tick svg{opacity:1}\n#auth .a-check input:focus-visible + .a-tick{outline:2px solid #fff;outline-offset:2px}\n#auth .a-link{color:#fff;text-decoration:none;opacity:.92}\n#auth .a-link:hover{text-decoration:underline}\n#auth .a-btn{width:100%;height:46px;border:0;border-radius:999px;background:#fff;color:#111;font:inherit;font-size:16px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:10px;-webkit-tap-highlight-color:transparent;transition:opacity .2s,transform .1s}\n#auth .a-btn:active{transform:scale(.98)}\n#auth .a-btn[disabled]{opacity:.65;cursor:default}\n#auth .a-spin{width:18px;height:18px;border-radius:50%;border:2.5px solid currentColor;border-right-color:transparent;animation:a-spin .7s linear infinite;display:none}\n#auth .a-btn.loading .a-spin{display:block}\n@keyframes a-spin{to{transform:rotate(360deg)}}\n#auth .a-alert{display:none;margin:0 0 14px;padding:10px 14px;border-radius:14px;font-size:14px;line-height:1.4;background:rgba(255,120,110,.22);border:1px solid rgba(255,180,171,.5);color:#ffe3e0}\n#auth .a-alert.show{display:block}\n#auth .a-alert.ok{background:rgba(80,200,120,.22);border-color:rgba(150,230,180,.5);color:#e4ffee}\n#auth .a-or{display:flex;align-items:center;gap:12px;margin:16px 0;color:rgba(255,255,255,.8);font-size:13px}\n#auth .a-or::before,#auth .a-or::after{content:\"\";flex:1;height:1px;background:rgba(255,255,255,.35)}\n#auth .a-google{width:100%;height:46px;border-radius:999px;border:1px solid rgba(255,255,255,.5);background:rgba(255,255,255,.06);color:#fff;font:inherit;font-size:15px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:10px;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background .2s}\n#auth .a-google:hover{background:rgba(255,255,255,.16)}\n#auth .a-google svg{width:20px;height:20px;flex:none;background:#fff;border-radius:50%;padding:2px}\n#auth .a-google[disabled]{opacity:.65;cursor:default}\n#auth .a-reg{margin:18px 0 0;text-align:center;font-size:14.5px}\n#auth .a-reg a{color:#fff;font-weight:700;text-decoration:none}\n#auth .a-reg a:hover{text-decoration:underline}\n@media (max-height:600px){#auth .a-wrap{align-items:flex-start}}\n@media (prefers-reduced-motion:reduce){#auth,#auth *{transition-duration:.01ms!important;animation-duration:.01ms!important}}\n#auth.reg .a-forgot-wrap{visibility:hidden}\n#auth .a-row{min-height:20px}\n\n/* ===== \u041c\u043e\u0434\u0430\u043b\u044c\u043d\u0435 \u0432\u0456\u043a\u043d\u043e \u0432\u0445\u043e\u0434\u0443 ===== */\n\n#auth{background:transparent;transform:none;overscroll-behavior:contain;touch-action:manipulation;\n  transition:opacity .28s ease,visibility 0s linear .28s}\n#auth.open{transition:opacity .28s ease,visibility 0s}\n#auth .a-bg{display:none}\n#auth .a-dim{position:fixed;inset:0;background:rgba(8,10,12,.55);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}\n#auth .a-wrap{padding:16px calc(16px + env(safe-area-inset-right,0px)) calc(16px + env(safe-area-inset-bottom,0px)) calc(16px + env(safe-area-inset-left,0px))}\n#auth .a-card{position:relative;width:100%;max-width:320px;padding:28px 22px 20px;border-radius:22px;\n  background:linear-gradient(160deg,rgba(48,52,56,.95),rgba(26,28,31,.95));\n  border:1px solid rgba(255,255,255,.16);box-shadow:0 30px 80px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.14);\n  opacity:0;transform:translateY(24px) scale(.94);transition:opacity .22s ease,transform .22s ease}\n#auth.open .a-card{opacity:1;transform:none;transition:opacity .35s ease,transform .5s cubic-bezier(.2,.9,.3,1.15)}\n/* \u0440\u043e\u0437\u043c\u0456\u0440\u0438 */\n#auth h1{font-size:22px;margin:0 0 16px}\n#auth .a-field{margin-bottom:10px}\n#auth .a-input{height:42px}\n/* 16px \u2014 \u0456\u043d\u0430\u043a\u0448\u0435 iOS \u0437\u0431\u0456\u043b\u044c\u0448\u0443\u0454 \u0441\u0442\u043e\u0440\u0456\u043d\u043a\u0443 \u043f\u0440\u0438 \u0444\u043e\u043a\u0443\u0441\u0456 \u043d\u0430 \u043f\u043e\u043b\u0456 */\n#auth .a-input input,#auth input{font-size:16px;padding:0 16px;-webkit-text-size-adjust:100%}\n#auth .a-input.has-eye input{padding-right:0}\n#auth .a-eye{width:42px}\n#auth .a-eye svg{width:18px;height:18px}\n#auth .a-row{margin:2px 4px 12px;font-size:12.5px}\n#auth .a-btn,#auth .a-google{height:42px;font-size:14.5px}\n#auth .a-or{margin:12px 0;font-size:12px}\n#auth .a-reg{margin:14px 0 0;font-size:13px}\n#auth .a-alert{font-size:13px;padding:8px 12px;margin-bottom:12px}\n#auth .a-close{position:absolute;top:10px;right:10px;width:28px;height:28px;background:rgba(255,255,255,.08);border:0;\n  -webkit-backdrop-filter:none;backdrop-filter:none;transition:background .2s,transform .3s}\n#auth .a-close:hover{background:rgba(255,255,255,.18);transform:rotate(90deg)}\n#auth .a-close svg{width:15px;height:15px}\n/* \u043f\u043e\u044f\u0432\u0430 \u0435\u043b\u0435\u043c\u0435\u043d\u0442\u0456\u0432 \u043f\u043e \u0447\u0435\u0440\u0437\u0456 (fill: backwards \u2014 \u0449\u043e\u0431 \u043d\u0435 \u0431\u043b\u043e\u043a\u0443\u0432\u0430\u0442\u0438 :active/hover \u043f\u0456\u0441\u043b\u044f \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043d\u043d\u044f) */\n@keyframes a-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}\n#auth.open .a-card>h1,#auth.open .a-card form>:not([hidden]),#auth.open .a-or,#auth.open .a-google,#auth.open .a-reg{\n  animation:a-rise .5s cubic-bezier(.2,.8,.3,1) backwards}\n#auth.open .a-card>h1{animation-delay:.12s}\n#auth.open form>:nth-child(1){animation-delay:.17s}\n#auth.open form>:nth-child(2){animation-delay:.22s}\n#auth.open form>#a-f-confirm{animation-delay:0s}\n#auth.open form>:nth-child(4){animation-delay:.28s}\n#auth.open form>:nth-child(5){animation-delay:.33s}\n#auth.open .a-or{animation-delay:.37s}\n#auth.open .a-google{animation-delay:.41s}\n#auth.open .a-reg{animation-delay:.45s}\n\n/* ===== \u0412\u0445\u0456\u0434 \u0447\u0435\u0440\u0435\u0437 CUB (\u043a\u043e\u0434 \u0456\u0437 cub.best/add) ===== */\n#auth .a-cub{display:none;position:relative}\n#auth.cub .a-card>h1,#auth.cub #a-form,#auth.cub .a-or,#auth.cub .a-google,#auth.cub .a-reg{display:none}\n#auth.cub .a-cub{display:block}\n#auth .a-cubbtn{margin-top:8px}\n#auth .a-cubbtn svg{background:none;padding:0;border-radius:0;color:#fff}\n#auth .a-cub h1{text-transform:none;font-size:20px;margin:0 0 12px;padding:0 30px}\n#auth .a-cub-txt{margin:0 0 14px;font-size:13.5px;line-height:1.55;color:rgba(255,255,255,.85);text-align:center}\n#auth .a-chip{display:inline-block;padding:1px 8px;border-radius:7px;background:rgba(255,255,255,.1);color:#e6cf9d;text-decoration:none;white-space:nowrap}\n#auth .a-back{position:absolute;top:-16px;left:-12px;width:28px;height:28px;border-radius:50%;border:0;background:rgba(255,255,255,.08);color:#fff;\n  display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background .2s}\n#auth .a-back:hover{background:rgba(255,255,255,.18)}\n#auth .a-back svg{width:16px;height:16px}\n#auth .a-code{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-bottom:14px}\n#auth .a-cell{height:44px;border-radius:8px 8px 3px 3px;background:rgba(255,255,255,.08);border-bottom:2px solid rgba(255,255,255,.4);\n  display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:700;color:rgba(255,255,255,.4);transition:border-color .2s,background .2s,transform .15s}\n#auth .a-cell.on{color:#fff}\n#auth .a-cell.cur{border-bottom-color:#fff;background:rgba(255,255,255,.14)}\n#auth .a-cell.pop{transform:scale(1.08)}\n#auth .a-cell.bad{border-bottom-color:#ffb4ab}\n#auth .a-pad{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-bottom:14px}\n#auth .a-pad button{height:38px;padding:0;border:0;border-radius:8px;background:rgba(255,255,255,.08);color:#fff;font:inherit;font-size:17px;font-weight:500;\n  display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:background .15s,transform .1s}\n#auth .a-pad button:active{background:rgba(255,255,255,.22);transform:scale(.94)}\n#auth .a-pad svg{width:19px;height:19px}\n#auth .a-cub-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}\n#auth .a-ghost{height:42px;border-radius:999px;border:1px solid rgba(255,255,255,.4);background:rgba(255,255,255,.06);color:#fff;text-decoration:none;\n  display:flex;align-items:center;justify-content:center;font-size:14.5px;font-weight:600;-webkit-tap-highlight-color:transparent;transition:background .2s}\n#auth .a-ghost:hover{background:rgba(255,255,255,.16)}\n#auth.open.cub .a-cub>*{animation:a-rise .45s cubic-bezier(.2,.8,.3,1) backwards}\n#auth.open.cub .a-cub>h1{animation-delay:.04s}\n#auth.open.cub .a-cub-txt{animation-delay:.08s}\n#auth.open.cub .a-code{animation-delay:.12s}\n#auth.open.cub .a-pad{animation-delay:.17s}\n#auth.open.cub .a-cub-row{animation-delay:.22s}\n\n/* ===== \u0413\u043e\u043b\u043e\u0432\u043d\u0438\u0439 \u0435\u043a\u0440\u0430\u043d \u0432\u0456\u043a\u043d\u0430 (\u0442\u0435\u043a\u0441\u0442 \u043f\u0440\u043e CUB) ===== */\n#auth .a-intro h1{text-transform:none;text-align:left;font-size:20px;line-height:1.25;margin:0 0 12px;padding-right:30px}\n#auth .a-intro-txt{margin:0 0 12px;font-size:13.5px;line-height:1.55;color:rgba(255,255,255,.85)}\n#auth .a-list{list-style:none;margin:0 0 18px;padding:0;font-size:13.5px;line-height:1.5;color:rgba(255,255,255,.85)}\n#auth .a-list li{position:relative;padding-left:14px;margin-bottom:3px}\n#auth .a-list li::before{content:\"\u2013\";position:absolute;left:0;color:rgba(255,255,255,.6)}\n#auth.cub .a-intro{display:none}\n#auth .a-cub h2{margin:0 0 12px;padding:0 30px;text-align:center;font-size:20px;font-weight:700;line-height:1.2}\n#auth.open .a-intro>*{animation:a-rise .5s cubic-bezier(.2,.8,.3,1) backwards}\n#auth.open .a-intro>h1{animation-delay:.10s}\n#auth.open .a-intro-txt{animation-delay:.15s}\n#auth.open .a-list{animation-delay:.20s}\n#auth.open .a-intro>.a-btn{animation-delay:.26s}\n#auth.open.cub .a-cub>h2{animation-delay:.04s}\n\n/* ===== \u0428\u0435\u0441\u0442\u0435\u0440\u043d\u044f, \u0437\u0433\u043e\u0440\u0442\u0430\u043d\u043d\u044f \u043c\u0435\u043d\u044e, \u0442\u043e\u0441\u0442 ===== */\n.actions .ico[hidden]{display:none}\n.navwrap{display:grid;grid-template-rows:1fr;background:rgba(15,15,15,.9);border-radius:0 0 22px 22px;overflow:hidden;transition:grid-template-rows .38s cubic-bezier(.4,0,.2,1),background .25s ease}\n.navwrap>.navin{overflow:hidden;min-height:0;transition:opacity .25s ease,transform .38s cubic-bezier(.4,0,.2,1)}\n.navwrap.closed>.navin{opacity:0;transform:translateY(-8px)}\n.navwrap:not(.closed)>.navin{opacity:1;transform:none}\n.navin{position:relative}\n.navfilter{position:absolute;right:15px;bottom:10px;width:32px;height:32px;border:1px solid rgba(255,255,255,.08);border-radius:50%;background:var(--chip);color:var(--fg);display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background .2s,color .2s,transform .15s,border-color .2s}\n.navfilter:active{transform:scale(.92);background:#333}\n.navfilter:focus-visible{outline:2px solid var(--fg);outline-offset:2px}\n.navfilter[aria-pressed=\"true\"]{background:var(--chip-active);color:var(--chip-active-fg);border-color:transparent}\n.navfilter svg{width:17px;height:17px}\n.navwrap.closed{grid-template-rows:0fr;background:transparent}\n.navwrap.closed nav{visibility:hidden;transition:visibility 0s linear .38s}\nheader.hide .navwrap{background:transparent}\nheader.hide .navwrap>.navin{opacity:0;transform:translateY(-8px);pointer-events:none}\n.navtoggle{display:flex;align-items:center;justify-content:center;width:52px;height:20px;margin:0 auto 6px;padding:0;border:0;border-radius:10px;\n  background:var(--chip);color:var(--muted);cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background .2s}\n.navtoggle:active{background:#333}\n.navtoggle svg{width:18px;height:18px;transition:transform .38s cubic-bezier(.4,0,.2,1)}\n.navtoggle[aria-expanded=\"false\"] svg{transform:rotate(180deg)}\n#toast{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 28px);z-index:950;max-width:calc(100% - 32px);padding:11px 18px;border-radius:999px;\n  background:#2a2a2a;color:#fff;font-size:14px;box-shadow:0 10px 30px rgba(0,0,0,.5);opacity:0;transform:translate(-50%,16px);pointer-events:none;\n  transition:opacity .25s ease,transform .35s cubic-bezier(.2,.9,.3,1.2)}\n#toast.show{opacity:1;transform:translate(-50%,0)}\n\n/* ===== \u041c\u043e\u0457 \u0441\u043f\u0438\u0441\u043a\u0438 ===== */\n#lists{display:none;flex-direction:column;align-items:center;justify-content:flex-start;gap:12px;padding:2px 0 8px}\n#lists.show{display:flex}\n\n.l-icons{display:flex;justify-content:center;gap:20px}\n.l-btn{display:flex;flex-direction:column;align-items:center;gap:4px;background:none;border:0;padding:0;color:var(--muted);font:inherit;font-size:11px;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:color .2s}\n.l-btn span.c{width:42px;height:42px;border-radius:50%;background:var(--chip);display:flex;align-items:center;justify-content:center;transition:background .2s,color .2s}\n.l-btn svg{width:20px;height:20px}\n.l-btn.active{color:var(--fg)}\n.l-btn.active span.c{background:var(--chip-active);color:var(--chip-active-fg)}\n.l-filter{display:none;flex-wrap:wrap;justify-content:center;gap:6px}\n.l-filter.show{display:flex}\n.l-filter button{flex:none;padding:5px 11px;border-radius:999px;border:0;background:var(--chip);color:var(--fg);font:inherit;font-size:12.5px;font-weight:500;white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background .2s,color .2s}\n.l-filter button.active{background:var(--chip-active);color:var(--chip-active-fg)}\n\n.brand,.brand span{color:#fff!important}\n.actions{gap:10px}\n.actions .login{display:none!important}\n.actions .login{flex:none;width:36px;height:36px;padding:0;border-radius:50%;display:flex;align-items:center;justify-content:center;overflow:hidden;background:rgba(255,255,255,.14);color:#fff;border:0;box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 0 0 1px rgba(255,255,255,.07);transition:transform .12s,background .2s}\n.actions .login:active{transform:scale(.93)}\n.actions .login.on{background:rgba(255,255,255,.22)}\n.actions .login svg{width:20px;height:20px}\n.actions .login img{width:100%;height:100%;object-fit:cover;display:block;border-radius:50%}\n.actions .ico{width:36px;height:36px;padding:0;border-radius:50%;align-items:center;justify-content:center;background:rgba(255,255,255,.14)}\n.actions .ico svg{width:19px;height:19px}\n.top{position:relative}\n.a-menu{position:absolute;right:15px;top:calc(100% + 2px);z-index:20;min-width:200px;padding:6px;border-radius:16px;background:rgba(32,34,40,.97);box-shadow:0 18px 50px rgba(0,0,0,.55),inset 0 0 0 1px rgba(255,255,255,.1);display:none}\n.a-menu.show{display:block}\n.a-menu button{display:block;width:100%;text-align:left;padding:11px 14px;border:0;border-radius:11px;background:none;color:#fff;font:inherit;font-size:14.5px;cursor:pointer}\n.a-menu button:active{background:rgba(255,255,255,.12)}\n.a-menu .who{padding:8px 14px 6px;font-size:12px;color:#aaa;word-break:break-all}\n";
  var HEADER = "<header>\n  <div class=\"hbar\">\n  <div class=\"top\">\n    <div class=\"brand\">\n      <span class=\"logo\" aria-hidden=\"true\"></span>\n      <span>Movily</span>\n    </div>\n    <div class=\"actions\">\n      <button class=\"login\" id=\"profile\" type=\"button\" aria-label=\"\u041f\u0440\u043e\u0444\u0456\u043b\u044c\"><svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"8.2\" r=\"4.2\"/><path d=\"M3.8 21c0-4.2 3.7-6.6 8.2-6.6s8.2 2.4 8.2 6.6c0 .6-.4 1-1 1H4.8c-.6 0-1-.4-1-1z\"/></svg></button>\n      <button class=\"ico\" id=\"search-action\" type=\"button\" aria-label=\"\u041f\u043e\u0448\u0443\u043a\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\"><circle cx=\"10.5\" cy=\"10.5\" r=\"6.8\"/><path d=\"M20.5 20.5l-5.2-5.2\"/></svg></button>\n      <button class=\"ico\" id=\"gear\" type=\"button\" aria-label=\"\u041d\u0430\u043b\u0430\u0448\u0442\u0443\u0432\u0430\u043d\u043d\u044f\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z\"/><circle cx=\"12\" cy=\"12\" r=\"3.1\"/></svg></button>\n    </div>\n  </div>\n  <div class=\"a-menu\" id=\"a-menu\" role=\"menu\"></div>\n  </div>\n  <div class=\"navwrap\" id=\"navwrap\"><div class=\"navin\"><nav id=\"nav\">\n    <div class=\"row\">\n      <a href=\"#\">\u041c\u043e\u0457 \u0441\u043f\u0438\u0441\u043a\u0438</a>\n    </div>\n    <div class=\"row\">\n      <a href=\"#\" class=\"active\">\u0413\u043e\u043b\u043e\u0432\u043d\u0430</a>\n      <a href=\"#\">\u041a\u0430\u0442\u0430\u043b\u043e\u0433</a>\n      <a href=\"#\">\u0424\u0456\u043b\u044c\u043c\u0438</a>\n    </div>\n    <div class=\"row\">\n      <a href=\"#\">\u041c\u0443\u043b\u044c\u0442\u0444\u0456\u043b\u044c\u043c\u0438</a>\n      <a href=\"#\">\u0421\u0435\u0440\u0456\u0430\u043b\u0438</a>\n      <a href=\"#\">\u0410\u043d\u0456\u043c\u0435</a>\n    </div>\n    <div class=\"row\">\n      <a href=\"#\">\u0420\u0435\u043b\u0456\u0437\u0438</a>\n      <a href=\"#\">\u041e\u0441\u043e\u0431\u0438</a>\n    </div>\n  </nav><button class=\"navfilter\" id=\"navfilter\" type=\"button\" aria-pressed=\"false\" aria-label=\"\u0424\u0456\u043b\u044c\u0442\u0440\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 7h9M17 7h3M4 17h3M11 17h9\"/><circle cx=\"15\" cy=\"7\" r=\"2\"/><circle cx=\"9\" cy=\"17\" r=\"2\"/></svg></button></div></div>\n  <button class=\"navtoggle\" id=\"navtoggle\" type=\"button\" aria-expanded=\"true\" aria-controls=\"nav\" aria-label=\"\u0421\u0445\u043e\u0432\u0430\u0442\u0438 \u043c\u0435\u043d\u044e\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 15l6-6 6 6\"/></svg></button>\n</header>";
  var AUTH = "<div id=\"toast\" role=\"status\" aria-live=\"polite\"></div>\n<div id=\"auth\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"a-title\" aria-hidden=\"true\">\n  <div class=\"a-dim\" aria-hidden=\"true\"></div>\n  <div class=\"a-wrap\" id=\"a-wrap\">\n    <div class=\"a-card\">\n      <button class=\"a-close\" id=\"a-close\" type=\"button\" aria-label=\"\u0417\u0430\u043a\u0440\u0438\u0442\u0438\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><path d=\"M6 6l12 12M18 6L6 18\"/></svg></button>\n      <div class=\"a-intro\" id=\"a-intro\">\n        <h1 id=\"a-title\">\u0429\u0435 \u043d\u0435 \u043c\u0430\u0454\u0442\u0435 \u043e\u0431\u043b\u0456\u043a\u043e\u0432\u043e\u0433\u043e \u0437\u0430\u043f\u0438\u0441\u0443?</h1>\n        <p class=\"a-intro-txt\">\u0412\u0456\u0434\u043a\u0440\u0438\u0439\u0442\u0435 \u0431\u0456\u043b\u044c\u0448\u0435 \u043c\u043e\u0436\u043b\u0438\u0432\u043e\u0441\u0442\u0435\u0439 \u0437 \u043e\u0431\u043b\u0456\u043a\u043e\u0432\u043e\u0433\u043e \u0437\u0430\u043f\u0438\u0441\u0443 CUB. \u0417\u0430\u0440\u0435\u0454\u0441\u0442\u0440\u0443\u0439\u0442\u0435\u0441\u044c \u043d\u0430 \u0441\u0430\u0439\u0442\u0456 <a class=\"a-chip\" href=\"https://cub.best\" target=\"_blank\" rel=\"noopener\">cub.best</a> \u0442\u0430 \u043e\u0442\u0440\u0438\u043c\u0430\u0439\u0442\u0435 \u0434\u043e\u0441\u0442\u0443\u043f \u0434\u043e \u0441\u0438\u043d\u0445\u0440\u043e\u043d\u0456\u0437\u0430\u0446\u0456\u0457 \u0432\u0430\u0448\u0438\u0445 \u0437\u0430\u043a\u043b\u0430\u0434\u043e\u043a, \u0442\u0430\u0439\u043c-\u043a\u043e\u0434\u0456\u0432 \u0442\u0430 \u0456\u043d\u0448\u0438\u0445 \u043c\u043e\u0436\u043b\u0438\u0432\u043e\u0441\u0442\u0435\u0439 \u043e\u0431\u043b\u0456\u043a\u043e\u0432\u043e\u0433\u043e \u0437\u0430\u043f\u0438\u0441\u0443 CUB.</p>\n        <ul class=\"a-list\">\n          <li>\u0417\u0430\u043a\u043b\u0430\u0434\u043a\u0438 \u0442\u0430 \u0456\u0441\u0442\u043e\u0440\u0456\u044f \u043f\u0435\u0440\u0435\u0433\u043b\u044f\u0434\u0456\u0432 \u0437\u0431\u0435\u0440\u0456\u0433\u0430\u044e\u0442\u044c\u0441\u044f \u0443 \u0445\u043c\u0430\u0440\u0456</li>\n          <li>\u0421\u0438\u043d\u0445\u0440\u043e\u043d\u0456\u0437\u0430\u0446\u0456\u044f \u043c\u0456\u0436 \u043f\u0440\u0438\u0441\u0442\u0440\u043e\u044f\u043c\u0438</li>\n          <li>\u0421\u043f\u043e\u0432\u0456\u0449\u0435\u043d\u043d\u044f \u043f\u0440\u043e \u043d\u043e\u0432\u0456 \u0441\u0435\u0440\u0456\u0457 \u0442\u0430 \u0440\u0435\u043b\u0456\u0437\u0438</li>\n          <li>\u0421\u0442\u0432\u043e\u0440\u044e\u0439\u0442\u0435 \u043a\u0456\u043b\u044c\u043a\u0430 \u043f\u0440\u043e\u0444\u0456\u043b\u0456\u0432 \u0432 \u043e\u0434\u043d\u043e\u043c\u0443 \u043e\u0431\u043b\u0456\u043a\u043e\u0432\u043e\u043c\u0443 \u0437\u0430\u043f\u0438\u0441\u0456</li>\n        </ul>\n        <button class=\"a-btn\" id=\"a-cub-open\" type=\"button\">\u0423\u0432\u0456\u0439\u0442\u0438</button>\n      </div>\n      <div class=\"a-alert\" id=\"a-alert\" role=\"alert\" aria-live=\"polite\"></div>\n      <div class=\"a-cub\" id=\"a-cub\">\n        <button class=\"a-back\" id=\"a-cub-back\" type=\"button\" aria-label=\"\u041d\u0430\u0437\u0430\u0434\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M15 5l-7 7 7 7\"/></svg></button>\n        <h2>\u0414\u043e\u0434\u0430\u0442\u0438 \u043f\u0440\u0438\u0441\u0442\u0440\u0456\u0439</h2>\n        <p class=\"a-cub-txt\">\u041f\u0435\u0440\u0435\u0439\u0434\u0456\u0442\u044c \u043d\u0430 <a class=\"a-chip\" href=\"https://cub.best/add\" target=\"_blank\" rel=\"noopener\">cub.best/add</a>, \u0449\u043e\u0431 \u043e\u0442\u0440\u0438\u043c\u0430\u0442\u0438 \u043a\u043e\u0434 \u0434\u043b\u044f \u0434\u043e\u0434\u0430\u0432\u0430\u043d\u043d\u044f \u043f\u0440\u0438\u0441\u0442\u0440\u043e\u044e.</p>\n        <div class=\"a-code\" id=\"a-code\" role=\"group\" aria-label=\"\u041a\u043e\u0434 \u0456\u0437 6 \u0446\u0438\u0444\u0440\">\n          <div class=\"a-cell\"></div><div class=\"a-cell\"></div><div class=\"a-cell\"></div><div class=\"a-cell\"></div><div class=\"a-cell\"></div><div class=\"a-cell\"></div>\n        </div>\n        <div class=\"a-pad\" id=\"a-pad\">\n          <button type=\"button\" data-k=\"0\">0</button><button type=\"button\" data-k=\"1\">1</button><button type=\"button\" data-k=\"2\">2</button><button type=\"button\" data-k=\"3\">3</button><button type=\"button\" data-k=\"4\">4</button>\n          <button type=\"button\" data-k=\"del\" aria-label=\"\u0421\u0442\u0435\u0440\u0442\u0438\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7 6-7z\"/><path d=\"M13 10l5 4M18 10l-5 4\"/></svg></button>\n          <button type=\"button\" data-k=\"5\">5</button><button type=\"button\" data-k=\"6\">6</button><button type=\"button\" data-k=\"7\">7</button><button type=\"button\" data-k=\"8\">8</button><button type=\"button\" data-k=\"9\">9</button>\n          <button type=\"button\" data-k=\"ok\" aria-label=\"\u041f\u0456\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u0438\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M20 6v6a2 2 0 0 1-2 2H5\"/><path d=\"M9 10l-4 4 4 4\"/></svg></button>\n        </div>\n        <div class=\"a-cub-row\">\n          <a class=\"a-ghost\" href=\"https://cub.best/add\" target=\"_blank\" rel=\"noopener\">\u0412\u0456\u0434\u043a\u0440\u0438\u0442\u0438 \u0441\u0430\u0439\u0442</a>\n          <button class=\"a-btn\" id=\"a-cub-submit\" type=\"button\"><span class=\"a-spin\" aria-hidden=\"true\"></span><span id=\"a-cub-text\">\u0423\u0432\u0456\u0439\u0442\u0438</span></button>\n        </div>\n      </div>\n    </div>\n  </div>\n</div>\n";
  var LISTS = "<section id=\"lists\" aria-label=\"\u041c\u043e\u0457 \u0441\u043f\u0438\u0441\u043a\u0438\">\n    <div class=\"l-icons\" id=\"l-icons\">\n      <button class=\"l-btn\" type=\"button\" data-list=\"history\"><span class=\"c\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/></svg></span>\u0406\u0441\u0442\u043e\u0440\u0456\u044f</button>\n      <button class=\"l-btn\" type=\"button\" data-list=\"liked\"><span class=\"c\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 20.5s-7.5-4.6-9-9.4C2 7.8 4 5 7 5c1.9 0 3.5 1 5 2.8C13.5 6 15.1 5 17 5c3 0 5 2.8 4 6.1-1.5 4.8-9 9.4-9 9.4z\"/></svg></span>\u0423\u043b\u044e\u0431\u043b\u0435\u043d\u0435</button>\n      <button class=\"l-btn\" type=\"button\" data-list=\"saved\"><span class=\"c\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.5L5 21V4.5a1 1 0 0 1 1-1z\"/></svg></span>\u0412\u0438\u0431\u0440\u0430\u043d\u0435</button>\n    </div>\n    <div class=\"l-filter\" id=\"l-filter\">\n      <button type=\"button\" class=\"active\">\u0423\u0441\u0456</button>\n      <button type=\"button\">\u0424\u0456\u043b\u044c\u043c\u0438</button>\n      <button type=\"button\">\u0421\u0435\u0440\u0456\u0430\u043b\u0438</button>\n      <button type=\"button\">\u041c\u0443\u043b\u044c\u0442\u0444\u0456\u043b\u044c\u043c\u0438</button>\n      <button type=\"button\">\u0410\u043d\u0456\u043c\u0435</button>\n    </div>\n  </section>";

  var host = null, root = null, hdr = null, hbar = null, lists = null, filterEl = null, chipsEl = null;
  var wasLoggedIn = false;
  var activeNav = 'main', activeList = '', activeFilter = 'all';

  function S() { return window.Lampa && Lampa.Storage; }
  function on() { try { return S() ? S().get(KEY, 'true') !== 'false' && S().get(KEY, 'true') !== false : true; } catch (e) { return true; } }
  function $(id) { return root.getElementById ? root.getElementById(id) : root.querySelector('#' + id); }

  /* ---------- the nav: label -> Lampa menu action ---------- */
  var NAV = {
    'Мої списки': 'lists',
    'Головна': 'main',
    'Каталог': 'catalog',
    'Фільми': 'movie',
    'Мультфільми': 'cartoon',
    'Серіали': 'tv',
    'Аніме': 'anime',
    'Релізи': 'relise',
    'Особи': 'myperson'
  };

  function menuItem(action) {
    return document.querySelector('.menu .menu__item.selector[data-action="' + action + '"]') ||
           document.querySelector('.menu__item[data-action="' + action + '"]');
  }
  function enter(node) {
    if (!node) return false;
    try { if (window.$) { window.$(node).trigger('hover:enter'); return true; } } catch (e) {}
    try { node.click(); return true; } catch (e) {}
    return false;
  }
  function source() { try { return String(S().field('source') || 'tmdb'); } catch (e) { return 'tmdb'; } }

  function go(action) {
    if (!window.Lampa) return;
    if (enter(menuItem(action))) return;
    /* the menu may not be built yet: the same activities Lampa's own menu opens */
    try {
      var T = function (k) { return Lampa.Lang.translate(k); };
      if (action === 'main') Lampa.Activity.push({ url: '', title: T('title_main') + ' - ' + source().toUpperCase(), component: 'main', source: source() });
      else if (action === 'movie' || action === 'tv') Lampa.Activity.push({ url: action, title: T(action === 'movie' ? 'menu_movies' : 'menu_tv') + ' - ' + source().toUpperCase(), component: 'category', source: source(), page: 1 });
      else if (action === 'anime') Lampa.Activity.push({ url: 'anime', title: T('menu_anime'), component: 'category', source: 'cub', page: 1 });
      else if (action === 'cartoon') Lampa.Activity.push({ url: 'movie', title: T('menu_multmovie') + ' - ' + source().toUpperCase(), component: 'category', genres: 16, page: 1 });
    } catch (e) {}
  }

  /* ---------- CSS / DOM ---------- */
  function build() {
    if (host) return;
    host = document.createElement('div');
    host.id = 'movily-shell';
    host.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:2147482000;';
    root = host.attachShadow({ mode: 'open' });
    var css = CSS.split('LOGO_DATA').join(LOGO);
    root.innerHTML =
      '<style>' + css + '\n' +
      ':host{all:initial;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}' +
      '*{-webkit-tap-highlight-color:transparent}' +
      'header{position:relative;padding-top:env(safe-area-inset-top,0px)}' +
      'header.search-open{background:rgba(15,15,15,.98)!important;-webkit-backdrop-filter:blur(12px)!important;backdrop-filter:blur(12px)!important}' +
      '.top{padding:7px 15px 1px!important}' +
      '.brand{gap:7px!important;font-size:21px!important}' +
      '.logo{width:26px!important;height:26px!important}' +
      '.actions{gap:12px!important}' +
      '.actions .ico{width:28px!important;height:28px!important}' +
      '.actions .ico svg{width:20px!important;height:20px!important}' +
      '.navtoggle{width:52px!important;height:20px!important;margin-bottom:6px!important;border-radius:10px!important}' +
      '.navtoggle svg{width:16px!important;height:16px!important}' +
      '#lists{gap:12px!important;padding:2px 15px 8px!important}' +
      '.l-icons{gap:20px!important}' +
      '.l-btn{gap:5px!important;font-size:11px!important}' +
      '.l-btn span.c{width:42px!important;height:42px!important}' +
      '.l-btn svg{width:20px!important;height:20px!important}' +
      '.l-filter{max-width:300px!important;gap:6px!important}' +
      '.l-filter button{padding:5px 10px!important;font-size:12.5px!important}' +
      '.card-back{display:none;position:fixed;top:calc(env(safe-area-inset-top,0px) + 8px);left:14px;z-index:2147482001;align-items:center;justify-content:center;gap:8px;min-height:40px;padding:0 15px 0 12px;border:1px solid rgba(255,255,255,.2);border-radius:999px;background:rgba(28,28,30,.82);color:#fff;font:inherit;font-size:14px;font-weight:600;line-height:1;box-shadow:0 3px 14px rgba(0,0,0,.24);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);cursor:pointer;pointer-events:auto;-webkit-tap-highlight-color:transparent}' +
      '.card-back svg{width:18px;height:18px;flex:none}' +
      'header.card-mode{height:0!important;padding:0!important;overflow:visible!important;background:transparent!important;pointer-events:none}' +
      'header.card-mode>*:not(.card-back){display:none!important}' +
      'header.card-mode .card-back{display:inline-flex}' +
      '#toast{z-index:950}' +
      '</style>' +
      HEADER.replace('</header>', LISTS + '<button class="card-back" id="card-back" type="button" aria-label="Назад"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span>Назад</span></button></header>') +
      AUTH;
    /* the sign-in window covers the whole screen, not only the header's box */
    document.body.appendChild(host);
    hdr = root.querySelector('header');
    hbar = root.querySelector('.hbar');
    lists = root.getElementById('lists');
    filterEl = root.getElementById('l-filter');
    chipsEl = filterEl;
    /* nothing of the mock's demo state: the real one is read from Lampa */
    root.querySelectorAll('#nav a').forEach(function (a) { a.classList.remove('active'); });
  }

  var cachedH = 0, lastTop = -1;
  function setTop(v) {
    if (v === lastTop) return;
    lastTop = v;
    document.documentElement.style.setProperty('--movily-top', v + 'px');
  }
  function measure() {
    if (!hdr) return;
    if (hdr.classList.contains('card-mode')) {
      document.documentElement.style.setProperty('--movily-hbar', '0px');
      setTop(0);
      return;
    }
    cachedH = hdr.offsetHeight;
    var barHeight = hbar.offsetHeight;
    hdr.style.setProperty('--hbar', barHeight + 'px');
    document.documentElement.style.setProperty('--movily-hbar', barHeight + 'px');
    /* Keep the page below every visible part of the compact header. The list
       buttons and filters remain visible when the main menu is collapsed. */
    var navwrap = root && root.getElementById('navwrap');
    if (navwrap && navwrap.classList.contains('closed')) {
      var toggle = root.getElementById('navtoggle');
      var toggleStyle = toggle ? getComputedStyle(toggle) : null;
      var toggleSpace = toggle ? toggle.offsetHeight + parseFloat(toggleStyle.marginTop || 0) + parseFloat(toggleStyle.marginBottom || 0) : 0;
      var safeTop = parseFloat(getComputedStyle(hdr).paddingTop) || 0;
      setTop(safeTop + hbar.offsetHeight + toggleSpace + (lists ? lists.offsetHeight : 0));
    } else setTop(cachedH);
  }

  function syncSearchHeader() {
    if (!hdr || !document.body) return;
    var active = document.body.classList.contains('search--open');
    if (hdr.classList.contains('search-open') === active) return;
    hdr.classList.toggle('search-open', active);
    if (active) { measure(); setTimeout(measure, 80); }
  }

  var STYLE_ID = 'movily-shell-page-css';
  function pageCss() {
    var st = document.getElementById(STYLE_ID);
    if (!st) { st = document.createElement('style'); st.id = STYLE_ID; (document.head || document.documentElement).appendChild(st); }
    /* Lampa's own header goes away, the pages start under the Movily header */
    st.textContent = [
      'html.movily-shell .head,html.movily-shell .head__menu-icon,html.movily-shell #snack-header-dock,html.movily-shell .snack-hbtn,html.movily-shell .navigation-bar,html.movily-shell .agnative-leftdock,html.movily-shell .agnative-topnav-shell,html.movily-shell .agnative-topnav-rightdock{display:none!important}',
      'html.movily-shell .wrap__content{padding-top:var(--movily-top,0px)!important;transition:translate .38s cubic-bezier(.4,0,.2,1)!important}',
      'html.movily-shell.movily-card-page .wrap__content,html.movily-shell.movily-card-page body.stv-float-head .wrap__content{padding-top:0!important}',
      'html.movily-shell .activity .scroll:not(.scroll--horizontal) > .scroll__content{padding-top:0!important}',
      'html.movily-shell body.stv-float-head .wrap__content{padding-top:var(--movily-top,0px)!important}',
      'html.movily-shell.movily-card-page body.stv-float-head .wrap__content{padding-top:0!important}',
      'html.movily-shell.movily-header-collapsed:not(.movily-card-page) .wrap__content{translate:0 calc(-1 * var(--movily-hbar,0px))!important}',
      '@supports not (translate:0 1px){html.movily-shell.movily-header-collapsed:not(.movily-card-page) .wrap__content{position:relative!important;top:calc(-1 * var(--movily-hbar,0px))!important}}',
      'html.movily-shell body.search--open .main-search .head-backward{display:none!important}',
      'html.movily-shell body.search--open .main-search .search-looking{display:none!important}',
      'html.movily-shell body.search--open .main-search .search__keypad{padding-top:max(var(--movily-top,62px),calc(env(safe-area-inset-top,0px) + 62px))!important;padding-left:0!important;padding-right:0!important}',
      'html.movily-shell body.search--open .main-search .search__keypad .simple-keyboard{display:flex!important;align-items:center!important;gap:10px!important;height:44px!important;width:100%!important;margin:6px 0 10px!important;padding:0 15px!important;border-radius:0!important;background:#272727!important;color:#aaa!important;box-sizing:border-box!important}',
      'html.movily-shell body.search--open .main-search .search__keypad .simple-keyboard::before{content:\'\'!important;display:block!important;flex:none!important;width:20px!important;height:20px!important;background:url("data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%23aaa\' stroke-width=\'2.4\' stroke-linecap=\'round\'><circle cx=\'10.5\' cy=\'10.5\' r=\'6.8\'/><path d=\'M20.5 20.5l-5.2-5.2\'/></svg>") center/contain no-repeat!important}',
      'html.movily-shell body.search--open .main-search .search__keypad .simple-keyboard-input{display:block!important;flex:1 1 auto!important;min-width:0!important;width:auto!important;height:100%!important;margin:0!important;padding:0!important;border:0!important;outline:0!important;border-radius:0!important;background:none!important;color:#fff!important;-webkit-text-fill-color:#fff!important;font:inherit!important;font-size:16px!important;-webkit-appearance:none!important;appearance:none!important}',
      'html.movily-shell body.search--open .main-search .search__keypad .simple-keyboard-input:focus,html.movily-shell body.search--open .main-search .search__keypad .simple-keyboard-input.focus{box-shadow:none!important;outline:none!important}',
      'html.movily-shell body.search--open .main-search .search__keypad .simple-keyboard-input::placeholder{color:#aaa!important;opacity:1!important}',
      'html.movily-shell body.search--open .main-search .search__keypad .simple-keyboard-buttons{display:none!important}'
    ].join('\n');
  }

  function apply() {
    var yes = on();
    document.documentElement.classList.toggle('movily-shell', yes);
    document.documentElement.classList.remove('movily-header-collapsed');
    if (hdr) hdr.classList.remove('hide');
    if (yes) { build(); host.style.display = ''; pageCss(); measure(); syncSearchHeader(); syncActive(); syncUser(); dropOld(); setTimeout(dropOld, 800); setTimeout(dropOld, 2500); }
    else {
      document.documentElement.classList.remove('movily-card-page');
      if (host) host.style.display = 'none';
    }
    try { if (window.Lampa && Lampa.Layer && Lampa.Layer.update) Lampa.Layer.update(); } catch (e) {}
  }

  /* ---------- which pill is lit, from the real activity ---------- */
  function currentAction() {
    try {
      var a = Lampa.Activity.active();
      if (!a) return 'main';
      var c = a.component, p = a;
      if (c === 'main') return 'main';
      if (c === 'favorite' || c === 'bookmarks' || c === 'watch_history') return 'lists';
      if (c === 'relise') return 'relise';
      if (c === 'myperson' || c === 'person' || c === 'persons') return 'myperson';
      if (c === 'catalog' || c === 'collections') return 'catalog';
      if (c === 'category' || c === 'category_full') {
        if (p.genres === 16 || String(p.genres) === '16') return 'cartoon';
        if (p.url === 'anime') return 'anime';
        if (p.url === 'movie') return 'movie';
        if (p.url === 'tv') return 'tv';
      }
    } catch (e) {}
    return '';
  }
  function isCardPage() {
    try {
      var a = Lampa.Activity.active();
      return !!a && a.component === 'full';
    } catch (e) { return false; }
  }
  function syncActive() {
    if (!root) return;
    var cardPage = isCardPage();
    if (hdr) {
      hdr.classList.toggle('card-mode', cardPage);
      if (cardPage) {
        hdr.classList.remove('hide');
        document.documentElement.classList.remove('movily-header-collapsed');
      }
    }
    document.documentElement.classList.toggle('movily-card-page', cardPage && on());
    var act = currentAction();
    root.querySelectorAll('#nav a').forEach(function (a) {
      a.classList.toggle('active', NAV[a.textContent.trim()] === act);
    });
    var listsOn = act === 'lists';
    /* the search field lives on Home only: every other screen has Lampa's own search through the field's Enter */
    var sb = root.querySelector('label.search');
    if (sb) sb.style.display = act === 'main' ? '' : 'none';
    lists.classList.toggle('show', listsOn);
    if (!listsOn) { filterEl.classList.remove('show'); activeList = ''; root.querySelectorAll('.l-btn').forEach(function (b) { b.classList.remove('active'); }); }
    else {
      var t = '';
      try { var a2 = Lampa.Activity.active(); t = a2.type || (a2.component === 'watch_history' ? 'history' : ''); } catch (e) {}
      root.querySelectorAll('.l-btn').forEach(function (b) {
        var m = { history: 'history', like: 'liked', book: 'saved' }[t];
        b.classList.toggle('active', b.dataset.list === m);
      });
      filterEl.classList.toggle('show', !!t);
    }
    measure();
  }

  /* ---------- «Мої списки» ---------- */
  var TYPE = { history: 'history', liked: 'like', saved: 'book' };
  function openList(name) {
    var type = TYPE[name];
    activeList = name;
    activeFilter = 'all';
    root.querySelectorAll('#l-filter button').forEach(function (b, i) { b.classList.toggle('active', i === 0); });
    try {
      if (type === 'history') Lampa.Activity.push(Object.assign({ url: '', page: 1 }, Lampa.Favorite.historyActivity()));
      else Lampa.Activity.push({ url: '', title: type === 'book' ? Lampa.Lang.translate('title_book') : Lampa.Lang.translate('title_like'), component: 'favorite', type: type, page: 1 });
    } catch (e) {}
  }

  /* the chips filter the cards Lampa's own screen shows */
  var CHIP = ['all', 'movie', 'tv', 'cartoon', 'anime'];
  function kind(c) {
    if (!c) return 'movie';
    var ids = c.genre_ids || (c.genres || []).map(function (g) { return g.id; }) || [];
    var cartoon = ids.indexOf(16) >= 0;
    var jp = (c.original_language || '') === 'ja';
    if (cartoon && jp) return 'anime';
    if (cartoon) return 'cartoon';
    return (c.name || c.number_of_seasons || c.first_air_date) && !c.title ? 'tv' : 'movie';
  }
  function applyFilter() {
    var cards = document.querySelectorAll('.activity--active .card');
    for (var i = 0; i < cards.length; i++) {
      var d = null;
      try { d = cards[i].card_data || (window.$ && window.$(cards[i]).data('card')) || null; } catch (e) {}
      var show = activeFilter === 'all' || (d && kind(d) === activeFilter);
      cards[i].style.display = show ? '' : 'none';
    }
    try { Lampa.Layer.update(); } catch (e) {}
  }

  /* ---------- sign-in: Lampa's own CUB device code ---------- */
  var CUB_HOSTS = ['cub.best', 'cub.black'];
  function loggedIn() {
    try { var p = Lampa.Account.Permit; return !!(p && p.account && p.account.token); } catch (e) { return false; }
  }
  function email() { try { return Lampa.Account.Permit.account.email || S().get('account_email', '') || ''; } catch (e) { return ''; } }
  var PERSON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8.2" r="4.2"/><path d="M3.8 21c0-4.2 3.7-6.6 8.2-6.6s8.2 2.4 8.2 6.6c0 .6-.4 1-1 1H4.8c-.6 0-1-.4-1-1z"/></svg>';
  function avatarUrl() {
    try {
      var ic = Lampa.Account.Permit.account.profile.icon;
      if (ic) return String(Lampa.Utils.protocol()) + String(Lampa.Manifest.cub_domain) + '/img/profiles/' + ic + '.png';
    } catch (e) {}
    return '';
  }
  var lastUserKey = null;
  function syncUser() {
    if (!root) return;
    var btn = root.getElementById('profile');
    var yes = loggedIn();
    var url = yes ? avatarUrl() : '';
    var key = yes + '|' + url;
    if (key === lastUserKey) return;           /* nothing changed: don't touch the DOM */
    lastUserKey = key;
    btn.classList.toggle('on', yes);
    btn.title = yes ? email() : 'Увійти';
    btn.innerHTML = url ? '<img alt="" src="' + url + '">' : PERSON;
    wasLoggedIn = yes;
  }

  /* the profile menu: switch profile / sign out (only when signed in) */
  function closeMenu() { var m = root && root.getElementById('a-menu'); if (m) m.classList.remove('show'); }
  function openMenu() {
    var m = root.getElementById('a-menu');
    m.innerHTML = '<div class="who"></div><button type="button" data-a="profile">Змінити профіль</button><button type="button" data-a="settings">Акаунт</button><button type="button" data-a="out">Вийти з акаунта</button>';
    m.querySelector('.who').textContent = email() || 'CUB';
    m.classList.add('show');
  }

  function deviceAdd(code) {
    /* the same request Lampa makes (Api.url() + 'device/add'), with the same fallbacks to the other host */
    var tries = [];
    try { tries.push(String(Lampa.Utils.protocol()) + String(Lampa.Manifest.cub_domain) + '/api/device/add'); } catch (e) {}
    CUB_HOSTS.forEach(function (h) { tries.push('https://' + h + '/api/device/add'); });
    tries = tries.filter(function (u, i) { return u.indexOf('undefined') < 0 && tries.indexOf(u) === i; });
    var idx = 0;
    function next() {
      if (idx >= tries.length) { var e = new Error('net'); e.code = 'cub/network'; return Promise.reject(e); }
      var url = tries[idx++];
      return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'code=' + encodeURIComponent(code) })
        .then(function (r) {
          if (!r.ok && (r.status === 400 || r.status === 415 || r.status === 422))
            return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: parseInt(code, 10) }) });
          return r;
        })
        .then(function (r) {
          return r.json().catch(function () { return null; }).then(function (d) {
            if (r.ok && d && (d.token || d.access_token)) return d;
            var e = new Error('bad'); e.code = 'cub/bad-code'; throw e;
          });
        })
        .catch(function (e) { if (e && e.code === 'cub/bad-code') throw e; return next(); });
    }
    return next();
  }

  function wireAuth() {
    var auth = root.getElementById('auth');
    var openBtn = root.querySelector('.actions .login');
    var alertBox = root.getElementById('a-alert');
    var cells = [].slice.call(root.querySelectorAll('#a-code .a-cell'));
    var submitBtn = root.getElementById('a-cub-submit'), submitText = root.getElementById('a-cub-text');
    var code = '', busy = false, lastFocus = null;

    function openAuth() { setView(false); lastFocus = document.activeElement; auth.classList.add('open'); auth.setAttribute('aria-hidden', 'false'); document.documentElement.style.overflow = 'hidden'; }
    function closeAuth() { auth.classList.remove('open'); auth.setAttribute('aria-hidden', 'true'); document.documentElement.style.overflow = ''; try { if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); } catch (e) {} }
    function showAlert(m, ok) { alertBox.textContent = m; alertBox.classList.toggle('ok', !!ok); alertBox.classList.add('show'); }
    function hideAlert() { alertBox.classList.remove('show'); }
    function renderCode(bad) {
      cells.forEach(function (c, i) {
        var ch = code[i];
        c.textContent = ch || '-';
        c.classList.toggle('on', !!ch);
        c.classList.toggle('cur', i === Math.min(code.length, 5) && !bad);
        c.classList.toggle('bad', !!bad);
      });
    }
    function setView(cub) { auth.classList.toggle('cub', !!cub); hideAlert(); if (cub) { code = ''; renderCode(); } }
    function push(k) {
      if (busy) return; hideAlert();
      if (k === 'del') code = code.slice(0, -1);
      else if (k === 'ok') { submit(); return; }
      else if (/^\d$/.test(k) && code.length < 6) {
        code += k; renderCode();
        var c = cells[code.length - 1]; c.classList.add('pop'); setTimeout(function () { c.classList.remove('pop'); }, 140);
        if (code.length === 6) setTimeout(submit, 180);
        return;
      }
      renderCode();
    }

    function submit() {
      if (busy) return; hideAlert();
      if (code.length !== 6) { showAlert('Введіть 6-значний код із cub.best/add'); return; }
      busy = true; submitBtn.disabled = true; submitBtn.classList.add('loading'); submitText.textContent = 'Входимо…';
      deviceAdd(code).then(function (d) {
        /* exactly what Lampa's own sign-in stores, then it reloads and Lampa picks the account up */
        S().set('account', d, true);
        S().set('account_email', d.email || (d.user && d.user.email) || '', true);
        showAlert('Успішний вхід!', true);
        setTimeout(function () { window.location.reload(); }, 700);
      }).catch(function (e) {
        var bad = e && e.code === 'cub/bad-code';
        showAlert(bad ? 'Код невірний або застарів. Отримайте новий на cub.best/add' : 'Не вдалося з’єднатися з CUB. Перевірте інтернет і спробуйте ще раз');
        code = ''; renderCode(bad); setTimeout(function () { renderCode(); }, 900);
      }).then(function () { busy = false; submitBtn.disabled = false; submitBtn.classList.remove('loading'); submitText.textContent = 'Увійти'; });
    }

    root.getElementById('a-close').addEventListener('click', closeAuth);
    root.getElementById('a-wrap').addEventListener('click', function (e) { if (e.target === e.currentTarget) closeAuth(); });
    root.getElementById('a-pad').addEventListener('click', function (e) { var b = e.target.closest('button[data-k]'); if (b) push(b.dataset.k); });
    root.getElementById('a-cub-open').addEventListener('click', function () { setView(true); });
    root.getElementById('a-cub-back').addEventListener('click', function () { setView(false); });
    submitBtn.addEventListener('click', submit);
    document.addEventListener('keydown', function (e) {
      if (!auth.classList.contains('open')) return;
      if (e.key === 'Escape') { closeAuth(); return; }
      if (!auth.classList.contains('cub') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) { push(e.key); e.preventDefault(); e.stopPropagation(); }
      else if (e.key === 'Backspace') { push('del'); e.preventDefault(); e.stopPropagation(); }
      else if (e.key === 'Enter') { submit(); e.preventDefault(); e.stopPropagation(); }
    }, true);
    document.addEventListener('paste', function (e) {
      if (!auth.classList.contains('cub')) return;
      var d = ((e.clipboardData || window.clipboardData).getData('text') || '').replace(/\D/g, '').slice(0, 6);
      if (d) { code = d; renderCode(); e.preventDefault(); if (d.length === 6) setTimeout(submit, 180); }
    });

    openBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (!loggedIn()) { closeMenu(); openAuth(); return; }
      var m = root.getElementById('a-menu');
      if (m.classList.contains('show')) closeMenu(); else openMenu();
    });
    root.getElementById('a-menu').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-a]'); if (!b) return;
      closeMenu();
      var a = b.dataset.a;
      try {
        if (a === 'out') Lampa.Account.logoff({ email: email() });
        else if (a === 'profile') { if (Lampa.Account.Profile && Lampa.Account.Profile.select) Lampa.Account.Profile.select(function () {}); else Lampa.Settings.open('account'); }
        else Lampa.Settings.open('account');
      } catch (er) {}
    });
    root.addEventListener('click', function (e) { if (!e.target.closest('#a-menu') && !e.target.closest('#profile')) closeMenu(); });
  }


  /* the old Snack TV chrome (bottom/top bar and the floating left dock) is removed from the page for good;
     Lampa's own .head and .menu stay in place (the menu actions, search and settings go through them) */
  var OLD = '.navigation-bar,.agnative-leftdock,#snack-header-dock,.agnative-topnav-shell,.agnative-topnav-rightdock,#agnative-topnav-clock,.agnative-control-panel';
  function dropOld() {
    if (!on()) return;
    var n = document.querySelectorAll(OLD);
    for (var i = 0; i < n.length; i++) if (n[i].parentNode) n[i].parentNode.removeChild(n[i]);
  }

  /* ---------- wiring ---------- */
  function wire() {
    root.getElementById('card-back').addEventListener('click', function () {
      try {
        if (Lampa.Activity && typeof Lampa.Activity.backward === 'function') Lampa.Activity.backward();
        else history.back();
      } catch (e) { try { history.back(); } catch (ignore) {} }
    });
    /* navigation pills */
    root.querySelectorAll('#nav a').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var act = NAV[a.textContent.trim()];
        if (!act) return;
        if (act === 'lists') {
          /* the screen of lists: the three buttons below choose which one */
          root.querySelectorAll('#nav a').forEach(function (x) { x.classList.toggle('active', x === a); });
          lists.classList.add('show');
          measure();
          return;
        }
        go(act);
      });
    });
    /* the three list buttons and the chips */
    root.querySelectorAll('.l-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        root.querySelectorAll('.l-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
        filterEl.classList.add('show');
        openList(b.dataset.list);
        setTimeout(measure, 50);
      });
    });
    var chips = [].slice.call(filterEl.querySelectorAll('button'));
    chips.forEach(function (c, i) {
      c.addEventListener('click', function () {
        chips.forEach(function (x) { x.classList.toggle('active', x === c); });
        activeFilter = CHIP[i] || 'all';
        applyFilter();
      });
    });
    /* Search opens Lampa's original search activity. */
    /* the gear: Lampa's settings */
    /* Lampa creates its own search input each time the page opens: give it the Home bar's placeholder. */
    (function () {
      var PH = 'Пошук фільмів і серіалів';
      function fix() {
        var i = document.getElementById('orsay-keyboard');
        if (i && i.getAttribute('placeholder') !== PH) { i.setAttribute('placeholder', PH); i.setAttribute('aria-label', 'Пошук'); i.setAttribute('inputmode', 'search'); i.setAttribute('enterkeyhint', 'search'); }
      }
      try {
        new MutationObserver(function () { if (document.body.classList.contains('search--open')) fix(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
      } catch (e) {}
      document.addEventListener('focusin', fix, true);
    })();
    try { new MutationObserver(syncSearchHeader).observe(document.body, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
    syncSearchHeader();
    var searchAction = root.getElementById('search-action');
    if (searchAction) searchAction.addEventListener('click', function () {
      try { if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.push === 'function') Lampa.Search && typeof Lampa.Search.open === 'function' ? Lampa.Search.open() : Lampa.Activity.push({ url: '', title: 'Пошук', component: 'search' }); } catch (e) {}
    });
    var gear = root.getElementById('gear');
    gear.addEventListener('click', function () {
      var s = document.querySelector('.open--settings');
      if (s) { enter(s) || s.click(); return; }
      go('settings');
    });
    /* the filter button next to the menu: Lampa's filter screen */
    var nf = root.getElementById('navfilter');
    nf.addEventListener('click', function () { nf.setAttribute('aria-pressed', 'false'); go('filter'); });
    /* Keep the content edge aligned with the visible compact header without
       changing page padding during an iOS scroll gesture. */
    var lastY = 0, pendingY = null, raf = 0;
    function setHeaderHidden(hidden) {
      hdr.classList.toggle('hide', hidden);
      document.documentElement.classList.toggle('movily-header-collapsed', hidden && !hdr.classList.contains('card-mode'));
    }
    function applyScroll() {
      raf = 0;
      var y = pendingY; pendingY = null;
      if (y === null) return;
      if (hdr.classList.contains('card-mode')) { setHeaderHidden(false); lastY = y; return; }
      var d = y - lastY, hide = hdr.classList.contains('hide');
      if (y <= 10) { if (hide) setHeaderHidden(false); }
      else if (d > 8) {
        if (!hide) setHeaderHidden(true);
        /* Close the large nav once scrolling starts. This keeps only the compact
           logo/settings row and prevents its background from covering posters. */
        if (wrap && !wrap.classList.contains('closed')) setClosed(true, false);
      }
      else if (d < -8) { if (hide) setHeaderHidden(false); }
      if (Math.abs(d) > 8 || y <= 10) lastY = y;
    }
    function onScroll(el) {
      pendingY = Math.max(0, el.scrollTop || 0);
      if (!raf) raf = requestAnimationFrame(applyScroll);
    }
    document.addEventListener('scroll', function (e) {
      var t = e.target;
      if (t && t.classList && t.classList.contains('scroll') && !t.classList.contains('scroll--horizontal') && t.closest('.activity--active')) onScroll(t);
      else if (t === document) onScroll(document.scrollingElement || document.documentElement);
    }, { passive: true, capture: true });
    /* the collapsible menu */
    var wrap = root.getElementById('navwrap'), tg = root.getElementById('navtoggle');
    function setClosed(closed, save) {
      wrap.classList.toggle('closed', closed);
      tg.setAttribute('aria-expanded', String(!closed));
      tg.setAttribute('aria-label', closed ? 'Показати меню' : 'Сховати меню');
      if (save) try { localStorage.setItem('movily-nav', closed ? 'closed' : 'open'); } catch (e) {}
      setTimeout(measure, 400); measure();
    }
    try {
      /* Migrate old installs once: the compact header is the default state. */
      if (!localStorage.getItem('movily-nav-default-v1')) {
        localStorage.setItem('movily-nav', 'closed');
        localStorage.setItem('movily-nav-default-v1', '1');
      }
      if (localStorage.getItem('movily-nav') === 'closed') setClosed(true, false);
    } catch (e) {}
    tg.addEventListener('click', function () { setClosed(!wrap.classList.contains('closed'), true); });
    /* toast for things the mock-up promised "later": none left, kept for parity */
    wireAuth();
    window.addEventListener('resize', measure);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', measure);
    window.addEventListener('load', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  }

  /* ---------- the setting ---------- */
  function addSetting() {
    var api = window.Lampa && Lampa.SettingsApi;
    if (!api || typeof api.addParam !== 'function' || api.__movily_shell_setting) return !!(api && api.__movily_shell_setting);
    api.__movily_shell_setting = true;
    api.addParam({
      component: 'interface',
      param: { name: KEY, type: 'trigger', default: true },
      field: { name: 'Шапка Movily', description: 'Шапка, навігація, «Мої списки» та вхід через CUB як у макеті Movily. Вимкніть, щоб повернути шапку Snack TV' },
      onChange: function () { apply(); }
    });
    return true;
  }

  function init() {
    addSetting();
    apply();
    if (on() && root && !root.__wired) { root.__wired = true; wire(); }
    try {
      Lampa.Listener.follow('activity', function () { setTimeout(syncActive, 60); });
      Lampa.Listener.follow('app', function () { setTimeout(syncActive, 200); });
      Lampa.Storage.listener.follow('change', function (e) {
        if (e.name === KEY) { apply(); if (on() && root && !root.__wired) { root.__wired = true; wire(); } }
        if (e.name === 'account' || e.name === 'account_email') syncUser();
      });
      /* cards drawn later: watch only the active screen, and only while a chip filter is on */
      var mo = null, moT = 0;
      Lampa.Listener.follow('activity', function () {
        if (mo) { mo.disconnect(); mo = null; }
        if (activeFilter === 'all' || currentAction() !== 'lists') return;
        setTimeout(function () {
          var box = document.querySelector('.activity--active'); if (!box) return;
          mo = new MutationObserver(function () { clearTimeout(moT); moT = setTimeout(applyFilter, 120); });
          mo.observe(box, { childList: true, subtree: true });
        }, 100);
      });
    } catch (e) {}
  }

  function ready() { return window.Lampa && Lampa.Listener && Lampa.Storage && Lampa.SettingsApi && Lampa.Activity && document.body; }
  (function wait() { if (ready()) init(); else setTimeout(wait, 150); })();
})();
