"""Fetch NBA standings, save them for the team draft page and print the leaderboard.

    python _teamdraft/update_results.py                 # ESPN, saves teamdraft/results.json
    python _teamdraft/update_results.py --source nba    # NBA API (pip install nba_api pandas)
    python _teamdraft/update_results.py --dry-run       # print only, save nothing

For a new season: replace teamdraft/draft.csv, change SEASON and delete results.json.
"""
import argparse
import csv
import json
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

SEASON = "2026-27"
GAMES_IN_SEASON = 82

SITE_FOLDER = Path(__file__).resolve().parent.parent / "teamdraft"
ESPN_URL = (
    "https://site.api.espn.com/apis/v2/sports/basketball/nba/standings"
    "?season={year}&seasontype=2"
)
# ESPN codes that differ from the ones on the draft board.
ESPN_CODES = {"WSH": "WAS", "NY": "NYK", "NO": "NOP", "UTAH": "UTA", "GS": "GSW", "SA": "SAS"}


def parse_espn(data, season):
    """Turn ESPN's standings into {team code: {"w": wins, "l": losses}}."""
    teams = {}
    for conference in data["children"]:
        standings = conference["standings"]
        if standings["seasonDisplayName"] != season:
            raise ValueError(f"ESPN sent season {standings['seasonDisplayName']}, not {season}")
        for entry in standings["entries"]:
            code = entry["team"]["abbreviation"]
            stats = {stat["name"]: stat.get("value") for stat in entry["stats"]}
            teams[ESPN_CODES.get(code, code)] = {"w": int(stats["wins"]), "l": int(stats["losses"])}
    return teams


def fetch_espn(season):
    url = ESPN_URL.format(year=int(season[:4]) + 1)
    with urllib.request.urlopen(url, timeout=30) as response:
        return parse_espn(json.load(response), season)


def fetch_nba(season):
    """The NBA API. It times out from GitHub's servers, so this is for running at home."""
    from nba_api.stats.endpoints import leaguestandingsv3
    from nba_api.stats.static import teams as nba_teams

    codes = {team["id"]: team["abbreviation"] for team in nba_teams.get_teams()}
    table = leaguestandingsv3.LeagueStandingsV3(season=season, timeout=60).get_data_frames()[0]
    return {
        codes[row["TeamID"]]: {"w": int(row["WINS"]), "l": int(row["LOSSES"])}
        for _, row in table.iterrows()
    }


def read_draft(path):
    with open(path, newline="", encoding="utf-8-sig") as file:
        return [
            {"pick": int(r["Pick"]), "team": r["Team"].strip(), "player": r["Playa"].strip(), "side": r["W/L"].strip()}
            for r in csv.DictReader(file)
        ]


def check(teams, draft, previous):
    """Raise ValueError if the standings look wrong, so bad data is never saved."""
    drafted = {pick["team"] for pick in draft}
    if len(teams) != 30 or set(teams) != drafted:
        raise ValueError(f"teams don't match the draft board: {sorted(set(teams) ^ drafted)}")
    wins = sum(t["w"] for t in teams.values())
    losses = sum(t["l"] for t in teams.values())
    if wins != losses:
        raise ValueError(f"total wins ({wins}) and losses ({losses}) differ")
    for code, team in teams.items():
        played = team["w"] + team["l"]
        if played > GAMES_IN_SEASON:
            raise ValueError(f"{code} has played {played} games")
        before = previous.get(code)
        if before and played < before["w"] + before["l"]:
            raise ValueError(f"{code} has fewer games than last time")


def score(draft, teams):
    """Add points and value to each pick, and return (picks, totals by player).

    Value is pick number minus performance rank. Picks are ranked by points per game
    played, and tied picks share the better rank. teamdraft/app.js does the same sums.
    """
    picks = []
    for pick in draft:
        team = teams[pick["team"]]
        points = team["w"] if pick["side"] == "W" else team["l"]
        played = team["w"] + team["l"]
        picks.append({**pick, "points": points, "rate": points / played if played else 0})
    totals = {}
    for pick in picks:
        pick["value"] = pick["pick"] - 1 - sum(other["rate"] > pick["rate"] for other in picks)
        totals[pick["player"]] = totals.get(pick["player"], 0) + pick["points"]
    return picks, totals


def report(picks, totals):
    print("LEADERBOARD")
    for player, points in sorted(totals.items(), key=lambda item: -item[1]):
        value = sum(p["value"] for p in picks if p["player"] == player)
        print(f"  {player:<6}{points:>5} points  {value:+d} value")
    print("\nPICK  PLAYER  TEAM  W/L  POINTS  VALUE")
    for p in picks:
        print(f"{p['pick']:>4}  {p['player']:<6}  {p['team']:<4}  {p['side']:<3}  {p['points']:>6}  {p['value']:>+5d}")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--source", choices=["espn", "nba"], default="espn")
    parser.add_argument("--dry-run", action="store_true", help="print the results without saving them")
    args = parser.parse_args()

    results_file = SITE_FOLDER / "results.json"
    saved = json.loads(results_file.read_text()) if results_file.exists() else {}
    previous = saved.get("teams", {}) if saved.get("season") == SEASON else {}
    draft = read_draft(SITE_FOLDER / "draft.csv")

    teams = (fetch_espn if args.source == "espn" else fetch_nba)(SEASON)
    try:
        check(teams, draft, previous)
    except ValueError as problem:
        sys.exit(f"Standings not saved: {problem}")

    report(*score(draft, teams))
    if args.dry_run:
        print("\nDry run: nothing saved.")
    elif teams == previous:
        print("\nNo new results.")
    else:
        updated = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        results = {"season": SEASON, "updated": updated, "teams": dict(sorted(teams.items()))}
        results_file.write_text(json.dumps(results, indent=1) + "\n")
        print(f"\nSaved {results_file.name}.")


if __name__ == "__main__":
    main()
