# Game Attendance

## まず行うこと
1. Supabaseで新規プロジェクトを作成する。
2. `supabase/schema.sql` を Supabase Dashboard > SQL Editor に貼り付けて Run。
3. Project Settings > API から Project URL と anon/public key を取得。
4. `app.js` 冒頭の `SUPABASE_URL` と `SUPABASE_ANON_KEY` を置き換える。
5. Authentication > URL Configuration で Site URL と Redirect URLs を設定する。
6. ローカルで `index.html` を Live Server などから開く。

## Supabase Auth 推奨設定
- Authentication > Providers > Email を有効化。
- Email confirmation は本番利用時は有効化推奨。
- Authentication > URL Configuration:
  - 開発時 Redirect URL: `http://127.0.0.1:5500/**`
  - 公開後 Redirect URL: `https://YOUR_GITHUB_NAME.github.io/YOUR_REPOSITORY/**`
  - Site URL は公開URLに設定。

## メール通知
メール通知は Resend と Supabase Edge Function を使う。
Supabase CLI で関数をデプロイし、以下のSecretsを設定:
- `RESEND_API_KEY`
- `NOTIFICATION_FROM_EMAIL` (Resendで検証済みの送信元アドレス)
関数名: `notify-attendance`

CLI例:
```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set RESEND_API_KEY=re_xxx NOTIFICATION_FROM_EMAIL="Game Attendance <notify@yourdomain.com>"
supabase functions deploy notify-attendance
```
Supabase URL / anon key / service role key はデプロイ環境の標準環境変数として利用する。service_role keyをブラウザ側へ絶対に置かない。

## 注意
- この初版は小規模グループ向けのMVP。
- 現在の画面では、履歴の月選択は始業日時の月で絞り込みます。月境界をまたぐ記録は集計時に分割されます。
- 週間/月間/日別の集計は日本時間4:00境界をブラウザ側で計算します。
- メール通知はEdge Functionのセットアップ完了後に有効になります。
- メール通知先が1000人を超える場合はページング処理の追加が必要です。
- メールアドレスの公開を避けるため、profilesには表示名のみ保存します。


## パスワード再設定
- アプリのログイン画面で「パスワードを忘れた場合」を選び、登録メールアドレスを送信。
- Supabase Authから届くメールのリンクを開き、新しいパスワードを設定。
- Supabase Dashboard > Authentication > URL Configuration の Redirect URLs に、開発URLとGitHub Pages URLを登録しておく。
- Authentication > Email Templates の Reset Password テンプレートを必要に応じて日本語に編集する。
