# Elasto Mania Online – GrahubaBuba

Starter 0.1, przed testami rozgrywki. Wymaga Node 22, PostgreSQL, DATABASE_URL, GATE_PASSWORD (wyłącznie w zmiennych środowiskowych), npm install, npm test, npm run build, npm start.

Silnik jest pobierany z przypiętego commitu Spryt/elma-web f39308cfc828ee022943000cd6af851482a3bc5a, wyłącznie kod MIT. Nie pobieramy oryginalnych grafik, poziomów, dźwięków ani cudzych powtórek na serwer. Import legalnie przygotowanych danych lev/, art/default/, snd/ i opcjonalnie rec/ z lokalnego folderu odbywa się w przeglądarce. Konwersja oryginalnego EXE i LGR wymaga dodatkowego narzędzia. 

Ranking ekipy jest NIEZWERYFIKOWANY fizycznie: sprawdza sesję, brak deklarowanego rewinda, strukturę zapisu, kroki fizyki i zgodność czasu. Nie jest pełnym antycheatem. TOTAL TIME liczy 54 konkretne wersje tras. Remisy rozstrzyga wcześniejsza data. Backup: scripts/backup.sh, trzymać poza serwerem i repo, zaszyfrowany. Bez skonfigurowanej bazy serwer nie uruchomi się; nie używać efemerycznego zapisu dla rekordów.

Do testów: Chrome/Edge, rzeczywiste dane, replay/ghost, PostgreSQL, restart i ponowny deploy, weryfikacja fizyczna, izolacja lokalnego cache i synchronizacja ustawień. Daily challenge i multiplayer później. Nie dodawać do katalogu przed testami. 
