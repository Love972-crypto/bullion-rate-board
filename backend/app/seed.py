import argparse

from app.bootstrap import seed_defaults, seed_sample_rate
from app.database import Base, SessionLocal, engine


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed local Bullion Rate Board data.")
    parser.add_argument("--sample", action="store_true", help="Also create a demo sample rate when no rates exist.")
    args = parser.parse_args()

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_defaults(db)
        if args.sample:
            seed_sample_rate(db)
    finally:
        db.close()
    if args.sample:
        print("Seeded admin, default settings, purity rules, and sample rates.")
    else:
        print("Seeded admin, default settings, and purity rules.")


if __name__ == "__main__":
    main()
