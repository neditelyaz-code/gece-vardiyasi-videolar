# Devir notu (yeni oturum için)

Bu repo, "Gizemli Hikayeler" YouTube kanalı için hazır videoları ve paylaşım betiklerini tutar.

- `videos/<ad>.mp4|.jpg|.txt`: seslendirilmiş, kontrol edilmiş videolar, kapak ve başlık/açıklama.
- `queue.json`: paylaşım planı. Her gün 19:00 (İstanbul): o günün serisinin 1. bölümü + bir önceki günün serisinin 2. bölümü. 20 Aralık 2026 yalnızca `bank`.
- `youtube_schedule.py`: videoları kanala **özel** olarak yükler ve `publish_at` saatinde otomatik yayınlanacak şekilde zamanlar. Yalnızca `videos/` içinde olan ve henüz yüklenmemiş olanları yükler; 2. bölümler sonradan eklendikçe tekrar çalıştırılır.
  - Ortam değişkenleri: `YT_CLIENT_ID`, `YT_CLIENT_SECRET` (Google Cloud, "TVs and Limited Input devices" OAuth client).
  - Giriş: betik bir kod yazar; kullanıcı google.com/device adresinde kanal hesabıyla (Gizemli Hikayeler) giriş yapıp kodu girer.
  - Önce `python3 youtube_schedule.py --dry-run` ile planı göster.
  - Yükleme sonrası `queue.json` güncellenir; commit edip `main` dalına push et.
- `post_instagram.py`: Instagram Reels için, henüz token yok, denenmedi.

Durum (18 Aralık 2026, gece): 11 birinci bölüm repoda. 2. bölümler (bank2, love2, …, dedi2) henüz yapılmadı; kullanıcı isteyince pipeline reposundaki `src/postready.sh` ile yapılıp buraya eklenecek.
Hiçbir şey henüz YouTube'a yüklenmedi. `bank` 20 Aralık 19:00'da yayınlanacağı için en geç 20 Aralık 18:30'a kadar yüklenmiş olmalı.

Video üretim hattı (kod): özel repo `neditelyaz-code/viral-shorts-pipeline`. Yeni bölüm yapmak için o repoyu da oturuma ekle; README.md nasıl çalıştığını anlatır.

18 Aralık gece denemesi: giriş iki kez başarılı oldu ama seçilen Google hesabının YouTube kanalı yoktu (`youtubeSignupRequired` / "no YouTube channel"). Betik artık girişten sonra kanal adını kontrol ediyor; "Gizemli Hikayeler" değilse hiçbir şey yüklemeden durur. Kullanıcı isteğiyle tüm plan 1 gün ileri alındı (başlangıç 20 Aralık). Girişte kanalın sahibi olan hesabı / Brand Account'u seçmek gerekiyor.
