package com.outthedoordeals.mapper;

import com.outthedoordeals.model.Dealer;
import com.outthedoordeals.model.marketcheck.MarketCheckDealerDto;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

import java.util.stream.Collectors;
import java.util.stream.Stream;

@Mapper(componentModel = "spring")
public interface DealerMapper {

    @Mapping(target = "dealerId",    source = "mcDealerId")
    @Mapping(target = "name",        source = "sellerName")
    @Mapping(target = "address",     expression = "java(formatAddress(dto))")
    @Mapping(target = "phone",       source = "sellerPhone")
    @Mapping(target = "website",     source = "inventoryUrl")
    @Mapping(target = "email",       source = "sellerEmail")
    @Mapping(target = "emailSource", expression = "java(dto.getSellerEmail() != null && !dto.getSellerEmail().isBlank() ? \"marketcheck\" : \"not_found\")")
    Dealer toDealer(MarketCheckDealerDto dto);

    default String formatAddress(MarketCheckDealerDto dto) {
        return Stream.of(dto.getStreet(), dto.getCity(), dto.getState(), dto.getZip())
                .filter(s -> s != null && !s.isBlank())
                .collect(Collectors.joining(", "));
    }
}
