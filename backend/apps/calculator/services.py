from dataclasses import asdict, dataclass

from apps.properties.models import Property


@dataclass(frozen=True)
class RentalCostSummary:
    """Deterministic per-person and total rental cost breakdown for a property."""

    occupant_divisor: int
    monthly_rent_flat: int
    monthly_rent_share: int
    maintenance_flat: int
    maintenance_share: int
    electricity_flat_estimate: int
    electricity_share: int
    wifi_flat_estimate: int
    wifi_share: int
    utilities_estimate_share: int
    total_monthly_flat_cost: int
    total_estimated_monthly_per_person: int
    security_deposit_flat: int
    deposit_share: int
    brokerage_flat: int
    brokerage_share: int
    moving_and_other_flat: int
    moving_and_other_share: int
    total_initial_payment_flat: int
    total_initial_payment_per_person: int

    def to_dict(self) -> dict[str, int]:
        return asdict(self)


def compute_property_cost_summary(
    prop: Property,
    *,
    split_count: int | None = None,
    wifi_override: int | None = None,
    electricity_override: int | None = None,
    moving_override: int | None = None,
    other_onetime_override: int | None = None,
) -> RentalCostSummary:
    """Compute transparent monthly and initial move-in rental costs (never hiding extra fees)."""
    default_divisor = (
        max(prop.max_occupants, 1)
        if prop.rent_basis == Property.RentBasis.ENTIRE_FLAT
        else 1
    )
    divisor = max(split_count or default_divisor, 1)

    if prop.rent_basis == Property.RentBasis.PER_ROOM:
        monthly_rent_flat = prop.monthly_rent * divisor
        rent_share = prop.monthly_rent
    else:
        monthly_rent_flat = prop.monthly_rent
        rent_share = round(prop.monthly_rent / divisor)

    maintenance_flat = prop.maintenance_monthly
    maintenance_share = round(maintenance_flat / divisor)

    electricity_flat = (
        0
        if prop.electricity_arrangement == Property.ElectricityArrangement.INCLUDED
        else (electricity_override if electricity_override is not None else prop.electricity_monthly_estimate)
    )
    electricity_share = round(electricity_flat / divisor)

    wifi_flat = wifi_override if wifi_override is not None else prop.wifi_monthly_estimate
    wifi_share = round(wifi_flat / divisor)

    utilities_share = electricity_share + wifi_share
    total_monthly_flat = monthly_rent_flat + maintenance_flat + electricity_flat + wifi_flat
    total_monthly_per_person = rent_share + maintenance_share + utilities_share

    deposit_flat = (
        prop.security_deposit * divisor
        if prop.rent_basis == Property.RentBasis.PER_ROOM
        else prop.security_deposit
    )
    deposit_share = (
        prop.security_deposit
        if prop.rent_basis == Property.RentBasis.PER_ROOM
        else round(prop.security_deposit / divisor)
    )

    brokerage_flat = prop.brokerage_amount
    brokerage_share = round(brokerage_flat / divisor)

    moving_cost = moving_override if moving_override is not None else prop.estimated_moving_cost
    other_cost = (
        other_onetime_override if other_onetime_override is not None else prop.other_onetime_charges
    )
    moving_other_flat = moving_cost + other_cost
    moving_other_share = round(moving_other_flat / divisor)

    total_initial_flat = (
        monthly_rent_flat + deposit_flat + brokerage_flat + moving_other_flat
    )
    total_initial_per_person = (
        rent_share + deposit_share + brokerage_share + moving_other_share
    )

    return RentalCostSummary(
        occupant_divisor=divisor,
        monthly_rent_flat=monthly_rent_flat,
        monthly_rent_share=rent_share,
        maintenance_flat=maintenance_flat,
        maintenance_share=maintenance_share,
        electricity_flat_estimate=electricity_flat,
        electricity_share=electricity_share,
        wifi_flat_estimate=wifi_flat,
        wifi_share=wifi_share,
        utilities_estimate_share=utilities_share,
        total_monthly_flat_cost=total_monthly_flat,
        total_estimated_monthly_per_person=total_monthly_per_person,
        security_deposit_flat=deposit_flat,
        deposit_share=deposit_share,
        brokerage_flat=brokerage_flat,
        brokerage_share=brokerage_share,
        moving_and_other_flat=moving_other_flat,
        moving_and_other_share=moving_other_share,
        total_initial_payment_flat=total_initial_flat,
        total_initial_payment_per_person=total_initial_per_person,
    )
