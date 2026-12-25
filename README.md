# Power Hero Card

Card compact de consum pentru Home Assistant. Valoarea curentă stă peste un grafic
construit din istoricul real al entității.

![Captură a cardului, cu date demonstrative](screenshot.png)

## Ce face

Graficul nu e decorativ. Cardul cere istoricul entității din recorder, pentru
intervalul pe care îl configurezi, și îl desenează ca linie cu arie sub ea. Între
două cereri de istoric, punctul curent se adaugă din starea live, așa că vârful
graficului rămâne la zi fără să interoghezi baza de date la fiecare secundă.

Culoarea urmează pragurile de severitate. Sub primul prag e verde, între praguri
chihlimbar, peste al doilea roșu, iar linia, aria și punctul final se colorează
împreună. Starea se vede fără să citești cifra.

Punctul de la capătul liniei pulsează cât timp trece curent prin el. La zero se
oprește, la fel și când sistemul cere mișcare redusă.

Dacă lipsește istoricul, de exemplu când recorder-ul nu păstrează entitatea, cardul
rămâne funcțional și afișează doar valoarea și butoanele.

## Instalare

### HACS

1. HACS, apoi Dashboard, apoi meniul din colț, apoi Custom repositories
2. Adaugă URL-ul acestui repo cu categoria Dashboard
3. Descarcă Power Hero Card
4. Reîncarcă pagina cu Ctrl+F5

### Manual

Copiază `power-hero-card.js` în `config/www/power-hero-card/`, apoi adaugă resursa din
Settings, Dashboards, meniul din colț, Resources:

```
/local/power-hero-card/power-hero-card.js    tip: JavaScript Module
```

## Configurare

```yaml
type: custom:power-hero-card
entity: sensor.server_current_consumption
name: Home Server
hours: 6
toggle: switch.server
problem: binary_sensor.server_overloaded
severity:
  atentie: 80
  rau: 150
stats:
  - entity: sensor.server_voltage
    name: Tensiune
  - entity: sensor.server_today_s_consumption
    name: Azi
  - entity: sensor.cost_server_azi
    name: Cost azi
```

| Opțiune | Tip | Obligatoriu | Ce face |
|---|---|---|---|
| `entity` | string | da | Entitatea numerică desenată în grafic |
| `name` | string | nu | Înlocuiește numele afișat |
| `hours` | număr | nu | Câte ore de istoric se cer, implicit 6 |
| `toggle` | string | nu | Entitate `switch` sau `input_boolean` pentru butonul din colț |
| `problem` | string | nu | `binary_sensor` care, pornit, afișează o etichetă de avertizare |
| `severity` | obiect | nu | Praguri `atentie` și `rau`, în unitatea entității |
| `stats` | listă | nu | Valori sub grafic. Acceptă id-uri simple sau obiecte cu `name` |

Un click pe orice valoare din partea de jos deschide fereastra de detalii a entității.

## Licență

MIT
