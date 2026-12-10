package com.itic.paris.platform.seeder;

import com.itic.paris.platform.jobboard.model.ContractType;
import com.itic.paris.platform.jobboard.repository.ContractTypeRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.util.List;

@Slf4j
@Component
@Order(3)
@RequiredArgsConstructor
public class ContractTypeSeeder implements ApplicationRunner {

    private final ContractTypeRepository contractTypeRepository;

    @Override
    public void run(ApplicationArguments args) {
        if (contractTypeRepository.count() > 0) return;

        List<ContractType> types = List.of(
                build("CDI",        "Contrat à Durée Indéterminée"),
                build("CDD",        "Contrat à Durée Déterminée"),
                withCode(build("Stage", "Convention de stage (2 à 6 mois)"), ContractType.STAGE),
                build("Alternance", "Contrat d'apprentissage ou de professionnalisation"),
                build("Inconnu",    "Type de contrat non déterminé par la source externe")
        );

        contractTypeRepository.saveAll(types);
        log.info("Seeded {} ContractType entries", types.size());
    }

    private static ContractType withCode(ContractType ct, String code) {
        ct.setCode(code);
        return ct;
    }

    private ContractType build(String label, String description) {
        ContractType ct = new ContractType();
        ct.setLabel(label);
        ct.setDescription(description);
        ct.setActive(true);
        return ct;
    }
}
