package com.outthedoordeals.mapper;

import com.outthedoordeals.model.CarListing;
import com.outthedoordeals.model.marketcheck.MarketCheckDealerInfoDto;
import com.outthedoordeals.model.marketcheck.MarketCheckListingDto;
import com.outthedoordeals.model.marketcheck.MarketCheckMediaDto;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Mapper(componentModel = "spring")
public interface CarListingMapper {

    @Mapping(target = "msrp",          source = "msrp")
    @Mapping(target = "priceReadLabel", ignore = true)
    @Mapping(target = "priceReadTone",  ignore = true)
    @Mapping(target = "priceReadDelta", ignore = true)
    @Mapping(target = "year",          source = "build.year")
    @Mapping(target = "make",          source = "build.make")
    @Mapping(target = "model",         source = "build.model")
    @Mapping(target = "trim",          source = "build.trim")
    @Mapping(target = "exteriorColor", source = "build.extColorGeneric")
    @Mapping(target = "condition",     source = "carType",     defaultValue = "used")
    @Mapping(target = "mileage",       source = "miles")
    @Mapping(target = "daysOnMarket",  source = "dom")
    @Mapping(target = "dealerId",      source = "dealer.id")
    @Mapping(target = "dealerName",    source = "dealer.name")
    @Mapping(target = "dealerPhone",   source = "dealer.phone")
    @Mapping(target = "dealerWebsite", source = "dealer.website")
    @Mapping(target = "dealerEmail",   source = "dealer.email")
    @Mapping(target = "dealerAddress", expression = "java(formatDealerAddress(dto.getDealer()))")
    @Mapping(target = "imageUrl",      expression = "java(firstPhoto(dto.getMedia()))")
    @Mapping(target = "source",        constant = "marketcheck")
    @Mapping(target = "listingUrl",    source = "vdpUrl")
    CarListing toCarListing(MarketCheckListingDto dto);

    default String formatDealerAddress(MarketCheckDealerInfoDto dealer) {
        if (dealer == null) return null;
        return Stream.of(dealer.getStreet(), dealer.getCity(), dealer.getState(), dealer.getZip())
                .filter(s -> s != null && !s.isBlank())
                .collect(Collectors.joining(", "));
    }

    default String firstPhoto(MarketCheckMediaDto media) {
        if (media == null || media.getPhotoLinks() == null || media.getPhotoLinks().isEmpty()) return null;
        return media.getPhotoLinks().get(0);
    }
}
