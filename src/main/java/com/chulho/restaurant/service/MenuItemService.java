package com.chulho.restaurant.service;

import com.chulho.restaurant.entity.Category;
import com.chulho.restaurant.entity.MenuItem;
import com.chulho.restaurant.exception.BusinessException;
import com.chulho.restaurant.exception.ResourceNotFoundException;
import com.chulho.restaurant.repository.MenuItemRepository;
import com.chulho.restaurant.repository.OrderItemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@Service
@RequiredArgsConstructor
public class MenuItemService {

    private final MenuItemRepository menuItemRepository;
    private final OrderItemRepository orderItemRepository;
    private final CategoryService categoryService;
    private final FileStorageService fileStorageService;

    public List<MenuItem> getAll(boolean includeInactive) {
        return menuItemRepository.findAll().stream()
                .filter(i -> includeInactive || Boolean.TRUE.equals(i.getActive()))
                .toList();
    }

    public List<MenuItem> getByCategory(Long categoryId, boolean includeInactive) {
        return menuItemRepository.findByCategoryId(categoryId).stream()
                .filter(i -> includeInactive || Boolean.TRUE.equals(i.getActive()))
                .toList();
    }

    public MenuItem getById(Long id) {
        return menuItemRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Menu item not found: " + id));
    }

    public MenuItem create(MenuItem item, Long categoryId) {
        Category category = categoryService.getById(categoryId);
        if (!Boolean.TRUE.equals(category.getActive())) {
            throw BusinessException.badRequest("That category is deactivated");
        }
        item.setId(null);
        item.setName(item.getName().trim());
        item.setCategory(category);
        item.setActive(true);
        if (item.getAvailable() == null) {
            item.setAvailable(true);
        }
        return menuItemRepository.save(item);
    }

    /** Price changes only affect future orders: past orders keep their own snapshot. */
    public MenuItem update(Long id, MenuItem updated, Long categoryId) {
        MenuItem existing = getById(id);
        existing.setName(updated.getName().trim());
        existing.setDescription(updated.getDescription());
        existing.setPrice(updated.getPrice());
        if (updated.getAvailable() != null) {
            existing.setAvailable(updated.getAvailable());
        }
        if (updated.getActive() != null) {
            existing.setActive(updated.getActive());
        }
        if (categoryId != null) {
            existing.setCategory(categoryService.getById(categoryId));
        }
        return menuItemRepository.save(existing);
    }

    public MenuItem setAvailability(Long id, boolean available) {
        MenuItem item = getById(id);
        item.setAvailable(available);
        return menuItemRepository.save(item);
    }

    public MenuItem setImage(Long id, MultipartFile file) {
        MenuItem item = getById(id);
        item.setImageUrl(fileStorageService.storeImage(file));
        return menuItemRepository.save(item);
    }

    /** Deletes an item that was never ordered; otherwise retires it so history stays intact. */
    @Transactional
    public String delete(Long id) {
        MenuItem item = getById(id);
        if (orderItemRepository.existsByMenuItemId(id)) {
            item.setActive(false);
            item.setAvailable(false);
            menuItemRepository.save(item);
            return "DEACTIVATED";
        }
        menuItemRepository.delete(item);
        return "DELETED";
    }
}
