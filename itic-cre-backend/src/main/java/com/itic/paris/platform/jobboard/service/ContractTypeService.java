package com.itic.paris.platform.jobboard.service;

import com.itic.paris.platform.auth.core.exception.AppException;
import com.itic.paris.platform.jobboard.model.ContractType;
import com.itic.paris.platform.jobboard.model.dtos.ContractTypeDTO;
import com.itic.paris.platform.jobboard.repository.ContractTypeRepository;
import com.itic.paris.platform.shared.local.MessageKey;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
public class ContractTypeService extends AbstractLabeledReferenceDataService<ContractType, ContractTypeDTO> {

    private final ContractTypeRepository contractTypeRepository;

    public ContractTypeService(ContractTypeRepository contractTypeRepository) {
        super(contractTypeRepository, ContractType::new, ContractTypeService::mapToDTO,
                MessageKey.CONTRACT_TYPE_NOT_FOUND, MessageKey.CONTRACT_TYPE_LABEL_ALREADY_EXISTS);
        this.contractTypeRepository = contractTypeRepository;
    }

    /**
     * Un type qui a un code (V72, ex. STAGE) sert a la plateforme : il ne se supprime pas (409), sinon plus aucun contrat
     * ne serait reconnu comme stage. Il peut etre renomme ou desactive (le code ne change jamais).
     */
    @Override
    public void delete(UUID id) {
        contractTypeRepository.findById(id).ifPresent(ct -> {
            if (ct.getCode() != null) {
                throw new AppException(HttpStatus.CONFLICT, MessageKey.CONTRACT_TYPE_HAS_CODE);
            }
        });
        super.delete(id);
    }

    public List<ContractTypeDTO> getActiveContractTypes() {
        return getActive();
    }

    private static ContractTypeDTO mapToDTO(ContractType contractType) {
        return new ContractTypeDTO(
                contractType.getId(),
                contractType.getLabel(),
                contractType.getDescription(),
                contractType.getActive(),
                contractType.getCreatedAt()
        );
    }
}
