RUCHY BROWNA — LABORATORIUM CZĄSTEK / MIKROLAB

Autor: ........................................................
Klasa: ........................................................
Przedmiot: fizyka
Data: .........................................................

OPIS I ZAKRES
Interaktywny materiał dla ucznia 2 klasy liceum. Projekt przedstawia
zjawisko ruchów Browna, jego podstawy molekularne, historię oraz
symulację 2D jednego pyłku i zespołu 120 niezależnych wirtualnych cząstek.
Zawiera regulację temperatury, lepkości i promienia, wykres MSD, skalę
mikroskopową, eksperymenty, zapis dwóch konfiguracji A/B, odczyt D
z wykresu, quiz 10 pytań oraz eksport pomiarów do CSV.

PLIKI
- index.html — jedyna kompletna strona projektu.
- style.css — wygląd, kontrast, responsywność i dwa motywy.
- script.js — fizyka, symulacja, wykres, doświadczenia i quiz.
- strona.html — krótkie przekierowanie do index.html dla starych linków.
- README.txt — dokumentacja i opis założeń modelu.

URUCHOMIENIE OFFLINE
1. Wypakuj folder. Otwórz index.html w Chrome, Firefox lub Safari.
2. Nie wymagamy internetu, żadnych bibliotek ani serwera.
3. Nie rozdzielaj plików index.html, style.css i script.js.
4. Zastosowano czcionki systemowe; nie ma pobierania Google Fonts.
5. Skala 10 μm jest nanoszona na obszar symulacji w jednostkach obrazu.
6. Klawisz P przełącza pauzę poza kontrolkami; spacja przewija stronę normalnie.

PUBLIKACJA
Prześlij cały folder do katalogu content na przydzielonym koncie,
zachowując wspólne położenie plików. Podstawowy adres kończy się
na /index.html; /strona.html przekierowuje do tego pliku.
Do GitHub Pages wystarczy przesłać pliki do głównego katalogu repozytorium
i w ustawieniach Pages włączyć publikację z wybranej gałęzi / (root).

WZORY I PRZELICZENIA
T [K] = t [°C] + 273,15
η [Pa·s] = η_woda(t) [mPa·s] × mnożnik × 10^-3
r [m] = r [μm] × 10^-6
D [m²/s] = k_B × T / (6π × η × r)
k_B = 1,380649 × 10^-23 J/K (wartość dokładna w SI)
D [μm²/s] = D [m²/s] × 10^12
Δx = √(2DΔt) × N(0,1); analogicznie Δy
MSD(t) = <Δx² + Δy²> = 4Dt (dla dyfuzji swobodnej w 2D)
Szacowanie D z dwóch punktów: D ≈ (MSD₂ − MSD₁) / [4(t₂ − t₁)].
Błąd względny pomiaru [%] = |D_pomiar − D_teoria| / D_teoria × 100.
N(0,1) uzyskujemy metodą Boxa–Mullera:
z = √(-2 ln(u)) cos(2πv), u i v niezależnie losowane w (0,1).

LEPKOŚĆ WODY — PRZYBLIŻENIE
Interpolacja liniowa pomiędzy wartościami (°C : mPa·s):
0 : 1,790; 10 : 1,307; 20 : 1,002; 30 : 0,797; 40 : 0,653;
50 : 0,547; 60 : 0,467; 70 : 0,404; 80 : 0,355; 90 : 0,315.
Wartości są zaokrąglonymi danymi referencyjnymi dla wody.
Suwak lepkości jest logarytmicznym mnożnikiem od ×1 do ×100.
Dla suwaka 75: mnożnik 100^(75/100) ≈ 31,62.
Przy 20°C odpowiada to lepkości około 31,7 mPa·s.
Mnożnik nie reprezentuje konkretnej chemicznie zdefiniowanej mieszaniny;
takich odpowiedników nie należy utożsamiać bez pomiarów.

OGRANICZENIA I UPROSZCZENIA
- Model dwuwymiarowy (2D), choć zjawisko w rzeczywistości zachodzi w 3D.
- Stała gęstość cieczy; nie obliczamy jej zmian z temperaturą.
- Brak oddziaływań pomiędzy pyłkami oraz ze ścianami naczynia.
- Brak bezwładności: użyto modelu dyfuzji w przybliżeniu nadtłumionym.
- Lepkość bazowej wody zależy tylko od temperatury, a dodatkowy mnożnik
  lepkości jest stały dla zadanej konfiguracji; nie modeluje chemii cieczy.
- Brak konwekcji, sedymentacji i gradientów temperatury.
- Kropki w tle jedynie ilustrują molekuły: NIE wywołują ruchu pyłku.
- Kroki normalne są losowe; różne przebiegi dają różne wyniki MSD.
- Wykres pomiarowy jest średnią z 120 wirtualnych cząstek, nie pomiarem
  aparaturą laboratoryjną. Cząstka obserwowana ma osobną trajektorię.
- Ślad jest ograniczony do ostatnich 1100 zapamiętanych punktów.
- Nie jest to pełny model hydrodynamiczny zderzeń, tylko model dydaktyczny.

KLAWIATURA I DOSTĘPNOŚĆ
TAB przechodzi między kontrolkami, ENTER i SPACJA uruchamiają przyciski,
strzałki zmieniają suwaki; klawisz P poza kontrolkami przełącza pauzę.
Spacja poza kontrolkami pozostaje dostępna do przewijania strony.
Link „Przejdź do treści” pojawia się po ustawieniu fokusu.
Opis dla czytników ekranu aktualizuje się tylko po zmianie parametrów, pauzie,
wznowieniu, resecie i wyczyszczeniu śladu. Blok wzoru nie ma aria-live.
Wybór motywu zapisywany jest lokalnie, jeśli przeglądarka na to pozwala;
gdy brak zapisu, wykorzystywana jest preferencja systemu.

BIBLIOGRAFIA
A. Einstein (1905), Annalen der Physik 17, 549.
M. von Smoluchowski (1906), Zur kinetischen Theorie der Brownschen
Molekularbewegung und der Suspensionen.
J. Perrin (1913), Les Atomes.
R. Brown (1828), A Brief Account of Microscopical Observations...
P. Hänggi, F. Marchesoni (2005), Introduction: 100 years of Brownian motion, Chaos.
Przed formalnym cytowaniem należy zweryfikować pełne szczegóły bibliografii.

ZMIANY W TEJ WERSJI
- Pomarańcz w jasnym motywie #b05a00, lepszy kontrast wykresu i legendy.
- Źródła wewnątrz main, skip-link do #tresc, poprawione odstępy w HTML.
- Tabela lepkości zawiera co 10°C dane od 0 do 90°C, nadal interpolowane.
- Ćwiczenie pokazuje dwa punkty pomiarowe i błędy względem D teoretycznego.
- Quiz ma 10 pytań, w tym dwa dodatkowe zadania rachunkowe/porównawcze.

POPRAWKA WYŚWIETLANIA
Przesunięto dekoracyjny podpis „CHAOS W MIKROSKALI” w głąb ilustracji,
aby nie był ucinany przez zaokrąglony obszar graficzny.

Poprawka widoku: podpis CHAOS W MIKROSKALI wyśrodkowany w ilustracji,
zabezpieczony przed przycięciem, z nową wersją adresu CSS dla GitHub Pages.
