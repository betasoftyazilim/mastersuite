# RELEASE AND SUPPLY-CHAIN RULES

## RELEASE GATE

- A release has a version, changelog entry, reproducible build/test evidence and an explicit rollback path.
- Secrets, local credentials, debug artifacts and generated caches never enter the release package.
- Dependency vulnerabilities are reviewed from direct and transitive dependencies; a skipped external scanner is named explicitly.

## SBOM AND PROVENANCE

- Generate a standard CycloneDX or SPDX SBOM for releases when the project has a supported generator.
- Preserve the SBOM with the release artifact and include the commit/version it describes.
- VEX or an equivalent documented justification is required when a shipped vulnerability is accepted as not exploitable.
- GitHub Actions and other CI actions should be pinned to immutable versions or commit SHAs where the platform supports it.

## BINARY/DERLEME TAZELİĞİ (Go, Rust ve diğer derlenmiş diller — canlı sunucuya deploy edilen servisler)

Kaynak kodda doğru bir değişiklik yapmak, o değişikliğin ÇALIŞAN sürece ulaştığı anlamına gelmez. "Koda ekledim" ile "canlıda çalışıyor" arasındaki boşluk, gerçek olayda defalarca yanlış "KAPANDI" raporuna yol açtı: kaynak doğruydu ama derlenip dağıtılan ikili dosya hâlâ eskiydi. Araştırma (reproducible builds, SLSA/Sigstore attestation, deploy-sonrası sürüm uçnoktası doğrulama — bkz. kaynaklar) aynı kalıbı doğruluyor: "built" ≠ "deployed", ve diskte yeni bir ikili olması bile yetmez çünkü servis yeniden başlatılmadan eski süreç isteklere cevap vermeye devam eder.

**Bir Go/Rust/derlenmiş-dil düzeltmesini "KAPANDI" demeden önce ZORUNLU zincir:**
1. **Zaman damgası kontrolü:** `ls -la <kaynak dosyası>` vs `ls -la <çalışan ikili>` (veya `stat`). İkili dosyanın değişim zamanı, kaynak dosyasının son düzenleme zamanından ÖNCEYSE, düzeltme kesinlikle ikilide değildir — matematiksel olarak imkânsız, daha ileri test gerekmez, direkt "deploy edilmemiş" denir.
2. **Sembol/davranış kanıtı:** `strings <ikili> | grep <yeni_fonksiyon_adı>` (Go/Rust ikilileri için) veya ikilinin sürüm/commit bilgisini (`--version`, `/version`, `/healthz` uç noktası — varsa) kontrol et. Derleme sırasında `-ldflags "-X main.commit=$(git rev-parse HEAD)"` (Go) veya `env!("GIT_HASH")`/`build.rs` (Rust) ile commit SHA ikiliye gömülmüşse bu kontrol tek komutla yapılır; gömülü değilse `strings` ile yeni fonksiyon adını arama en ucuz alternatif.
3. **Süreç yeniden başlatma kanıtı:** `systemctl show <servis> -p ActiveEnterTimestamp,MainPID` — bu zaman damgası derleme/kopyalama zamanından SONRA olmalı. Disk üzerinde yeni ikili olsa bile servis yeniden başlatılmadıysa eski süreç hâlâ bellekte çalışıp isteklere cevap verir.
4. **Uçtan uca canlı doğrulama:** Sadece dosya/süreç kontrolü yetmez — düzeltmenin asıl etkisini gerçek bir istek/senaryoyla tetikleyip SONUCU gözle (ör. yeni bir alan adı oluşturup SELinux bağlamının otomatik doğru geldiğini görmek, bir API çağrısının yeni alanı döndürdüğünü görmek). Sadece "dosya tarihleri tutarlı" demek de yeterli kanıt değildir, gerçek davranış testiyle tamamlanmalıdır.

Bu 4 adımdan biri bile atlanmışsa durum **"Atanmadı / Açık — derleme+dağıtım doğrulanmadı"**dır, "KAPANDI" değil. Raporu yapan oturumun kendi beyanı tek başına kanıt sayılmaz; her "KAPANDI" iddiası bağımsız bir oturum/denetçi tarafından bu zincirle yeniden test edilmeden kabul edilmez (bkz. `ai-reliability.md` — kanıtsız "tamamlandı" iddiası yasak kuralıyla aynı aile).

Kaynaklar: [Built is not Deployed: The Stale-Artifact Trap](https://hackernoon.com/built-is-not-deployed-the-stale-artifact-trap) · [Verify your GitHub Actions deployment actually landed](https://dev.to/leo_rio/verify-that-your-github-actions-deployment-actually-landed-on-the-server-2160) · [Reproducing Go binaries byte-by-byte](https://words.filippo.io/reproducing-go-binaries-byte-by-byte/) · [Artifact Binary Provenance](https://sdlc.kosli.com/controls/build/binary_provenance/)

## EVIDENCE

Run `node tools/release.js <path>` and report every PASS, FAIL and SKIPPED row literally. Never call a release ready from a green local check alone when the package or deployment artifact was not inspected.
