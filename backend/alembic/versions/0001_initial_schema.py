"""initial schema

Revision ID: 0001
Revises:
Create Date: 2026-06-23
"""

from alembic import op
import sqlalchemy as sa

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("username", sa.String(length=80), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("full_name", sa.String(length=160), nullable=True),
        sa.Column("role", sa.String(length=40), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("must_change_password", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_users")),
    )
    op.create_index(op.f("ix_users_username"), "users", ["username"], unique=True)

    op.create_table(
        "purity_rules",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("karat", sa.Integer(), nullable=False),
        sa.Column("factor", sa.Numeric(8, 6), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("factor > 0 AND factor <= 1", name=op.f("ck_purity_rules_factor_range")),
        sa.CheckConstraint("karat > 0 AND karat <= 24", name=op.f("ck_purity_rules_karat_range")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_purity_rules")),
    )

    op.create_table(
        "rate_snapshots",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("source", sa.String(length=40), nullable=False),
        sa.Column("gold_24k_per_10g", sa.Numeric(18, 4), nullable=False),
        sa.Column("silver_per_kg", sa.Numeric(18, 4), nullable=False),
        sa.Column("gold_premium_per_10g", sa.Numeric(18, 4), nullable=False),
        sa.Column("gold_margin_per_10g", sa.Numeric(18, 4), nullable=False),
        sa.Column("gold_buy_spread_per_10g", sa.Numeric(18, 4), nullable=False),
        sa.Column("gold_sell_spread_per_10g", sa.Numeric(18, 4), nullable=False),
        sa.Column("silver_premium_per_kg", sa.Numeric(18, 4), nullable=False),
        sa.Column("silver_margin_per_kg", sa.Numeric(18, 4), nullable=False),
        sa.Column("silver_buy_spread_per_kg", sa.Numeric(18, 4), nullable=False),
        sa.Column("silver_sell_spread_per_kg", sa.Numeric(18, 4), nullable=False),
        sa.Column("gst_enabled", sa.Boolean(), nullable=False),
        sa.Column("gst_percentage", sa.Numeric(8, 4), nullable=False),
        sa.Column("validity_minutes", sa.Integer(), nullable=False),
        sa.Column("valid_until", sa.DateTime(timezone=True), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_by", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("gold_24k_per_10g > 0", name=op.f("ck_rate_snapshots_gold_24k_positive")),
        sa.CheckConstraint("gst_percentage >= 0", name=op.f("ck_rate_snapshots_gst_non_negative")),
        sa.CheckConstraint("silver_per_kg > 0", name=op.f("ck_rate_snapshots_silver_positive")),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], name=op.f("fk_rate_snapshots_created_by_users")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_rate_snapshots")),
    )

    op.create_table(
        "settings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("key", sa.String(length=120), nullable=False),
        sa.Column("value", sa.Text(), nullable=False),
        sa.Column("updated_by", sa.Integer(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["updated_by"], ["users.id"], name=op.f("fk_settings_updated_by_users")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_settings")),
    )
    op.create_index(op.f("ix_settings_key"), "settings", ["key"], unique=True)

    op.create_table(
        "rate_locks",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("customer_name", sa.String(length=160), nullable=False),
        sa.Column("customer_mobile", sa.String(length=40), nullable=False),
        sa.Column("metal", sa.String(length=40), nullable=False),
        sa.Column("purity", sa.String(length=40), nullable=True),
        sa.Column("locked_rate_per_gram", sa.Numeric(18, 4), nullable=False),
        sa.Column("quantity_grams", sa.Numeric(18, 4), nullable=False),
        sa.Column("total_estimated_value", sa.Numeric(18, 4), nullable=False),
        sa.Column("valid_until", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(length=40), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_by", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("locked_rate_per_gram > 0", name=op.f("ck_rate_locks_locked_rate_positive")),
        sa.CheckConstraint("quantity_grams > 0", name=op.f("ck_rate_locks_quantity_positive")),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], name=op.f("fk_rate_locks_created_by_users")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_rate_locks")),
    )

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("action", sa.String(length=80), nullable=False),
        sa.Column("entity_type", sa.String(length=80), nullable=False),
        sa.Column("entity_id", sa.String(length=80), nullable=True),
        sa.Column("old_value", sa.JSON(), nullable=True),
        sa.Column("new_value", sa.JSON(), nullable=True),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("ip_address", sa.String(length=80), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_audit_logs_user_id_users")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_audit_logs")),
    )


def downgrade() -> None:
    op.drop_table("audit_logs")
    op.drop_table("rate_locks")
    op.drop_index(op.f("ix_settings_key"), table_name="settings")
    op.drop_table("settings")
    op.drop_table("rate_snapshots")
    op.drop_table("purity_rules")
    op.drop_index(op.f("ix_users_username"), table_name="users")
    op.drop_table("users")
